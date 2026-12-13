import {Router, type Request, type Response} from "express";
import {rateLimit} from "express-rate-limit";
import {pool} from "../db/pool.js";
import {createDb} from "../db/kysely.js";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import {requireAuth, type AuthLocals} from "../middleware/auth.js";
import {requireAdmin} from "../middleware/admin.js";
import {GiftCodesRepository, popupOf, previewGift} from "../repository/GiftCodes.repository.js";
import {GIFT_REFUSAL_MESSAGES, generateGiftCode, giftCodeRefusal, normalizeGiftCode, validateGiftSettings} from "../utils/giftCodes.js";
import {SHOP_ITEMS, shopItem} from "../utils/shop.js";
import {chipSets} from "../utils/chipSets.js";
import {plinkoBallSets} from "../utils/plinkoBalls.js";
import {imageBackgroundSets} from "../utils/backgroundSets.js";
import {ADVENT_ITEMS} from "../utils/advent.js";
import {SEASON_ITEMS} from "../utils/seasons.js";
import {routeParam} from "../utils/validation.js";

/*
 * Codes cadeaux et codes promo (voir backend/src/utils/giftCodes.ts).
 * Joueur connecté :
 * - POST /gift-codes/redeem { code } → { label, granted: { credits, xp, spins, tickets, items }, popup: { id, title,
 *   body, format, css }, credits, level, xp } (solde, niveau et XP après ; null en mode admin, où rien n'est donné
 *   ni enregistré mais la popup s'affiche). 404 code inconnu, 410 expiré / désactivé / épuisé, 409 déjà utilisé,
 *   429 trop d'essais (10 codes refusés par quart d'heure et par compte).
 * Administrateur :
 * - GET /gift-codes → { codes: [GiftCodeAdmin] } (avec le nombre d'utilisations)
 * - GET /gift-codes/items → { items: [identifiants des objets qu'un code peut donner] }
 * - POST /gift-codes { code?, random?, ...paramètres } → le code créé (409 s'il existe déjà) ; random : code au hasard
 * - PUT /gift-codes/:id { ...paramètres } → le code modifié (tout sauf le code lui-même)
 * - DELETE /gift-codes/:id → supprime un code jamais utilisé (409 sinon : on le désactive)
 * - GET /gift-codes/:id/uses → { uses: [{ userId, username, usedAt, rewards }] }
 */
const router = Router();
const db = createDb(pool);
const codes = new GiftCodesRepository(db);

// Objets qu'un code peut donner : ceux de la boutique (sauf les améliorations), du calendrier et des passes
const isGiftItem = (id: string): boolean => {
    const item = shopItem(id);
    return !!item && item.kind !== "upgrade";
};

// Essais refusés (code inconnu, expiré…) : 10 par quart d'heure et par compte, pour qu'on ne devine pas les codes
const redeemLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false,
    skipSuccessfulRequests: true,
    keyGenerator: (_req: Request, res: Response) => `gift:${(res as Response<unknown, AuthLocals>).locals.userId}`,
    message: {status: "error", message: "Trop d'essais : réessaie dans un quart d'heure."},
});

const refusalStatus = {unknown: 404, inactive: 410, expired: 410, exhausted: 410, used: 409} as const;

router.use(requireAuth);

router.post("/redeem", redeemLimiter, asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    const raw = (req.body as { code?: unknown } | undefined)?.code;
    const code = normalizeGiftCode(raw);
    if (!code) return void res.status(404).json({status: "error", reason: "unknown", message: GIFT_REFUSAL_MESSAGES.unknown});

    // mode admin : la popup s'affiche (pour la voir comme un joueur), mais rien n'est donné ni enregistré
    if (res.locals.ghost) {
        const row = await codes.find(code);
        const refusal = giftCodeRefusal(row && {active: row.active, expiresAt: row.expires_at, maxUses: null}, 0, false);
        if (!row || refusal) {
            const reason = refusal ?? "unknown";
            return void res.status(refusalStatus[reason]).json({status: "error", reason, message: GIFT_REFUSAL_MESSAGES[reason]});
        }
        return void res.status(200).json({status: "ok", data: {
            label: row.label, granted: previewGift(row.rewards), popup: popupOf(row), credits: null, level: null, xp: null,
        }});
    }

    const result = await codes.redeem(res.locals.userId!, code);
    if (!result.ok) {
        return void res.status(refusalStatus[result.reason]).json({status: "error", reason: result.reason, message: GIFT_REFUSAL_MESSAGES[result.reason]});
    }
    const {label, granted, popup, credits, level, xp} = result;
    res.status(200).json({status: "ok", data: {label, granted, popup, credits, level, xp}});
}));

// Console d'administration
router.use(requireAdmin(db));

router.get("/", asyncHandler(async (_req: Request, res: Response) => {
    res.status(200).json({status: "ok", data: {codes: await codes.list()}});
}));

router.get("/items", (_req: Request, res: Response) => {
    const items = [
        ...Object.values(SHOP_ITEMS).filter(i => i.kind !== "upgrade").map(i => i.id),
        ...Object.keys(ADVENT_ITEMS),
        ...Object.keys(SEASON_ITEMS),
        ...imageBackgroundSets().flatMap(s => s.backgrounds.map(b => b.id)),
        ...chipSets().map(c => c.id),
        ...plinkoBallSets().flatMap(s => s.balls.map(b => b.id)),
    ];
    res.status(200).json({status: "ok", data: {items: [...new Set(items)].filter(isGiftItem)}});
});

router.post("/", asyncHandler(async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { code?: unknown; random?: unknown };
    const settings = validateGiftSettings(req.body, isGiftItem);
    if (!settings.ok) return void res.status(400).json({status: "error", message: settings.error});

    if (body.random === true) {
        // code au hasard : on retire au sort dans le cas (très rare) où il existe déjà
        for (let attempt = 0; attempt < 5; attempt++) {
            const label = generateGiftCode();
            const created = await codes.create(normalizeGiftCode(label)!, label, settings.value);
            if (created) return void res.status(201).json({status: "ok", data: created});
        }
        return void res.status(500).json({status: "error", message: "Impossible de tirer un code libre, réessaie"});
    }

    const code = normalizeGiftCode(body.code);
    if (!code) return void res.status(400).json({status: "error", message: "Code : 3 à 24 lettres et chiffres (espaces et tirets ignorés)"});
    // affiché comme tapé, en majuscules (« NOEL-2026 »)
    const label = (body.code as string).trim().toUpperCase().replace(/\s+/g, " ").slice(0, 40);
    const created = await codes.create(code, label, settings.value);
    if (!created) return void res.status(409).json({status: "error", message: "Ce code existe déjà"});
    res.status(201).json({status: "ok", data: created});
}));

router.put("/:id", asyncHandler(async (req: Request, res: Response) => {
    const id = Number(routeParam(req.params, "id"));
    if (!Number.isInteger(id)) return void res.status(404).json({status: "error", message: "Code introuvable"});
    const settings = validateGiftSettings(req.body, isGiftItem);
    if (!settings.ok) return void res.status(400).json({status: "error", message: settings.error});
    const updated = await codes.update(id, settings.value);
    if (!updated) return void res.status(404).json({status: "error", message: "Code introuvable"});
    res.status(200).json({status: "ok", data: updated});
}));

router.delete("/:id", asyncHandler(async (req: Request, res: Response) => {
    const id = Number(routeParam(req.params, "id"));
    const result = Number.isInteger(id) ? await codes.remove(id) : "missing";
    if (result === "missing") return void res.status(404).json({status: "error", message: "Code introuvable"});
    if (result === "used") return void res.status(409).json({status: "error", message: "Ce code a déjà servi : désactive-le plutôt"});
    res.status(200).json({status: "ok", data: {deleted: id}});
}));

router.get("/:id/uses", asyncHandler(async (req: Request, res: Response) => {
    const id = Number(routeParam(req.params, "id"));
    if (!Number.isInteger(id)) return void res.status(404).json({status: "error", message: "Code introuvable"});
    res.status(200).json({status: "ok", data: {uses: await codes.uses(id)}});
}));

export default router;

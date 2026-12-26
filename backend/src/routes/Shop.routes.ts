import {achievements} from "../services/achievements/index.js";
import {backgroundChanged, shopBought} from "../services/achievements/events.js";
import {Router, type Request, type Response} from "express";
import {pool} from "../db/pool.js";
import {createDb} from "../db/kysely.js";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import {requireAuth, type AuthLocals} from "../middleware/auth.js";
import {isAdmin} from "../middleware/admin.js";
import {ShopRepository} from "../repository/Shop.repository.js";
import {patternBackground, shopItem, SHOP_ITEMS, tierBackgroundLevel} from "../utils/shop.js";
import {DEFAULT_BALL, plinkoBall, plinkoBallSets} from "../utils/plinkoBalls.js";
import {chipSet, chipSets, DEFAULT_CHIP_SET} from "../utils/chipSets.js";
import {imageBackgroundSets} from "../utils/backgroundSets.js";
import {defaultStyleId, isStyleKind} from "../utils/gameStyles.js";
import {rooms} from "./Multi.routes.js";
import {discountedPrice} from "../utils/upgrades.js";
import {ADVENT_ITEMS} from "../utils/advent.js";
import {SEASON_ITEMS} from "../utils/seasons.js";

/*
 * Boutique (JWT requis)
 * - GET /shop : prix des objets, objets possédés, fond choisi et crédits du joueur
 * - POST /shop/buy { itemId } : achète un objet avec ses crédits (cosmétiques : remise de l'amélioration « Remise » ;
 *   améliorations : un niveau après l'autre, voir utils/upgrades.ts). Les objets de Noël ne s'achètent pas (403) :
 *   ils se gagnent dans le calendrier de l'avent (utils/advent.ts), puis se portent comme les autres.
 * - PUT /shop/background { itemId } : choisit un fond possédé ou débloqué par le niveau (null : fond par défaut),
 *   ou un fond à motif « pat:<motif>/<couleur 1>/<couleur 2> » dont on a le motif et les couleurs
 * - GET /shop/plinko-balls : séries de billes de Plinko (lues dans public/plinko_ball), couleurs et prix
 * - PUT /shop/plinko-ball { itemId } : choisit une bille possédée (null ou bille par défaut : la bille par défaut)
 * - GET /shop/chip-sets : jeux de jetons (lus dans public/chips), images et prix
 * - PUT /shop/victory-effect { itemId } : choisit un effet de victoire possédé (null : les confettis, offerts)
 * - PUT /shop/style { kind, itemId } : choisit un style de jeu possédé (dés et tapis du Yams, tapis, billes et queue
 *   du billard ; null ou le classique : le style classique, offert)
 * - GET /shop/best-sellers : ventes de chaque objet, du plus acheté cette semaine (puis depuis toujours) au moins acheté
 * - GET /shop/backgrounds : fonds en images (drapeaux… lus dans public/backgrounds), images de chaque format et prix
 * - PUT /shop/chip-set { itemId } : choisit un jeu de jetons possédé (null ou jeu classique : les jetons classiques)
 */
const router = Router();
const db = createDb(pool);
const shop = new ShopRepository(db);

// Styles des jeux du multijoueur : en vente pour les administrateurs seulement, comme l'onglet Multijoueur (en test)
const betaRefused = async (kind: string, userId: string) => isStyleKind(kind) && !await isAdmin(db, userId);

router.use(requireAuth);

// Tout ce qui se vend ou se débloque (mode admin : tout est à essayer)
const everything = () => [
    ...Object.keys(SHOP_ITEMS),
    ...plinkoBallSets().flatMap(s => s.balls.map(b => b.id)),
    ...chipSets().map(s => s.id),
    ...imageBackgroundSets().flatMap(s => s.backgrounds.map(b => b.id)),
    ...Object.keys(ADVENT_ITEMS),
    ...Object.keys(SEASON_ITEMS),
];

router.get("/", asyncHandler(async (_req: Request, res: Response<unknown, AuthLocals>) => {
    const state = await shop.state(res.locals.userId!);
    if (res.locals.ghost) state.owned = everything();
    res.status(200).json({status: "ok", data: {...state, prices: Object.fromEntries(Object.values(SHOP_ITEMS).map(i => [i.id, i.price]))}});
}));

// Ventes de tous les objets, triées : « À la une » en montre les premiers, les rubriques s'en servent pour trier
router.get("/best-sellers", asyncHandler(async (_req: Request, res: Response) => {
    res.status(200).json({status: "ok", data: {items: await shop.bestSellers()}});
}));

router.get("/plinko-balls", (_req: Request, res: Response) => {
    res.status(200).json({status: "ok", data: {defaultBall: DEFAULT_BALL, sets: plinkoBallSets()}});
});

router.get("/backgrounds", (_req: Request, res: Response) => {
    res.status(200).json({status: "ok", data: {sets: imageBackgroundSets()}});
});

router.get("/chip-sets", (_req: Request, res: Response) => {
    res.status(200).json({status: "ok", data: {defaultSet: DEFAULT_CHIP_SET, sets: chipSets()}});
});

router.put("/chip-set", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    const userId = res.locals.userId!;
    const itemId: unknown = req.body?.itemId ?? null;
    if (itemId !== null && itemId !== DEFAULT_CHIP_SET) {
        const set = chipSet(itemId);
        if (!set) return void res.status(404).json({status: "error", message: "Ces jetons n'existent pas"});
        if (!res.locals.ghost && !await shop.owns(userId, set.id)) return void res.status(403).json({status: "error", message: "Achète d'abord ces jetons"});
    }
    const chosen = itemId === DEFAULT_CHIP_SET ? null : itemId as string | null;
    await shop.setChipSet(userId, chosen);
    res.status(200).json({status: "ok", data: {chipSet: chosen}});
}));

router.put("/plinko-ball", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    const userId = res.locals.userId!;
    const itemId: unknown = req.body?.itemId ?? null;
    if (itemId !== null && itemId !== DEFAULT_BALL) {
        const ball = plinkoBall(itemId);
        if (!ball) return void res.status(404).json({status: "error", message: "Cette bille n'existe pas"});
        if (!res.locals.ghost && !await shop.owns(userId, ball.id)) return void res.status(403).json({status: "error", message: "Achète d'abord cette bille"});
    }
    const chosen = itemId === DEFAULT_BALL ? null : itemId as string | null;
    await shop.setPlinkoBall(userId, chosen);
    res.status(200).json({status: "ok", data: {plinkoBall: chosen}});
}));

router.post("/buy", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    const item = shopItem(req.body?.itemId);
    if (!item) return void res.status(404).json({status: "error", message: "Cet objet n'existe pas"});
    if (item.event) {
        const message = item.event === "season" ? "Cet objet se gagne dans le passe de saison" : "Cet objet se gagne dans le calendrier de l'avent";
        return void res.status(403).json({status: "error", message});
    }
    if (res.locals.ghost) return void res.status(409).json({status: "error", message: "Mode admin : tout est déjà débloqué"});
    const userId = res.locals.userId!;
    if (await betaRefused(item.kind, userId)) return void res.status(404).json({status: "error", message: "Cet objet n'existe pas"});
    // remise sur les cosmétiques seulement
    const price = item.kind === "upgrade" ? item.price : discountedPrice(item.price, await shop.upgradeLevels(userId));
    const result = await shop.buy(userId, {...item, price});
    if (!result.ok) {
        const message = result.reason === "owned" ? "Tu as déjà cet objet"
            : result.reason === "credits" ? "Pas assez de crédits"
            : result.reason === "requires" ? "Achète d'abord le niveau d'avant" : "Compte introuvable";
        return void res.status(result.reason === "credits" ? 402 : 409).json({status: "error", message});
    }
    void achievements.track(userId, ctx => shopBought(ctx, price));
    res.status(200).json({status: "ok", data: {itemId: item.id, credits: result.credits}});
}));

router.put("/victory-effect", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    const userId = res.locals.userId!;
    const itemId: unknown = req.body?.itemId ?? null;
    if (itemId !== null) {
        const item = shopItem(itemId);
        if (!item || item.kind !== "victory-effect") return void res.status(404).json({status: "error", message: "Cet effet n'existe pas"});
        if (!res.locals.ghost && !await shop.owns(userId, item.id)) {
            return void res.status(403).json({status: "error", message: "Achète d'abord cet effet"});
        }
    }
    await shop.setVictoryEffect(userId, itemId as string | null);
    res.status(200).json({status: "ok", data: {victoryEffect: itemId}});
}));

router.put("/style", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    const userId = res.locals.userId!;
    const kind: unknown = req.body?.kind;
    if (!isStyleKind(kind)) return void res.status(400).json({status: "error", message: "Ce style n'existe pas"});
    let itemId: unknown = req.body?.itemId ?? null;
    if (itemId === defaultStyleId(kind)) itemId = null;
    if (itemId !== null) {
        const item = shopItem(itemId);
        if (!item || item.kind !== kind) return void res.status(404).json({status: "error", message: "Ce style n'existe pas"});
        if (!res.locals.ghost && !await shop.owns(userId, item.id)) return void res.status(403).json({status: "error", message: "Achète-le d'abord"});
    }
    await shop.setStyle(userId, kind, itemId as string | null);
    rooms.setStyle(userId, kind, itemId as string | null);
    res.status(200).json({status: "ok", data: {kind, itemId}});
}));

router.put("/background", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    const userId = res.locals.userId!;
    const itemId: unknown = req.body?.itemId ?? null;
    const tierLevel = tierBackgroundLevel(itemId);
    const pattern = patternBackground(itemId);
    if (res.locals.ghost) {
        // mode admin : tout fond existant se porte (remis à zéro en sortant du mode)
        if (itemId !== null && tierLevel === undefined && !pattern && shopItem(itemId)?.kind !== "background") {
            return void res.status(404).json({status: "error", message: "Ce fond n'existe pas"});
        }
    } else if (pattern) {
        // fond à motif : le motif et ses deux couleurs (sauf les offertes) doivent être achetés
        const missing = (await Promise.all(pattern.needs.map(async id => (await shop.owns(userId, id) ? null : id)))).filter(id => id !== null);
        if (missing.length > 0) {
            const message = missing.some(id => id.startsWith("pattern-")) ? "Achète d'abord ce motif" : "Achète d'abord ces couleurs";
            return void res.status(403).json({status: "error", message});
        }
    } else if (tierLevel !== undefined) {
        if (await shop.level(userId) < tierLevel) {
            return void res.status(403).json({status: "error", message: `Ce fond se débloque au niveau ${tierLevel}`});
        }
    } else if (itemId !== null) {
        const item = shopItem(itemId);
        if (!item || item.kind !== "background") return void res.status(404).json({status: "error", message: "Ce fond n'existe pas"});
        if (!await shop.owns(userId, item.id)) return void res.status(403).json({status: "error", message: "Achète d'abord ce fond"});
    }
    await shop.setBackground(userId, itemId as string | null);
    void achievements.track(userId, backgroundChanged);
    res.status(200).json({status: "ok", data: {background: itemId}});
}));

export default router;

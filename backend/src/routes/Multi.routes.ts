import {Router, type Request, type Response} from "express";
import {rateLimit} from "express-rate-limit";
import {pool} from "../db/pool.js";
import {createDb} from "../db/kysely.js";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import {peekUserId, requireAuth} from "../middleware/auth.js";
import {requireAdmin} from "../middleware/admin.js";
import {routeParam} from "../utils/validation.js";
import {UsersRepository} from "../repository/Users.repository.js";
import {isBotLevel} from "../utils/bots/levels.js";
import {isGhost} from "../services/adminMode.js";
import {maintenance} from "../services/maintenance.js";
import {createPokerBank} from "../services/pokerBank.js";
import {cleanCode, cleanName, createRooms, type Identity, isRoomGame, NAME_MAX, NAME_MIN, RoomError} from "../services/rooms.js";

/*
 * Onglet Multijoueur : salons à code (voir services/rooms.ts), ouverts à tous, invités compris (sans compte, juste un
 * pseudo). Seules les routes /multi/admin sont réservées aux administrateurs.
 * Le jeton du joueur dans un salon passe dans l'en-tête `X-Room-Token`.
 * - POST /multi/rooms { game, name? } : nouveau salon, jeu présélectionné ({ code, token }) ; `name` : pseudo d'un invité
 * - POST /multi/rooms/:code/join { name? } : entrer dans le salon ({ token })
 * - GET /multi/rooms/:code?v=<version> : le salon ; avec `v`, attend (jusqu'à 25 s) une version plus récente
 * - Chef du salon : POST /multi/rooms/:code/game { game } : choisir le jeu ; POST /multi/rooms/:code/start : lancer
 *   la partie ; POST /multi/rooms/:code/lobby : revenir au salon d'attente ;
 *   POST /multi/rooms/:code/swap { player, spectator } : le spectateur prend la place du joueur (salon d'attente)
 * - POST /multi/rooms/:code/stake { cave } : accepter la cave de la prochaine table de poker (null : changer d'avis)
 * - Chef : POST /multi/rooms/:code/settings { settings } : régler le jeu choisi (utils/gameSettings.ts)
 * - Chef : POST /multi/rooms/:code/bots { level } : ajouter un robot (niveau 1 à 5) ;
 *   POST /multi/rooms/:code/bots/:id/remove : le retirer
 * - POST /multi/rooms/:code/play { move } : un coup (le dernier ramène le salon en attente, avec le résultat)
 * - POST /multi/rooms/:code/leave : quitter le salon
 * - Administrateur : GET /multi/admin/rooms : tous les salons ; GET /multi/admin/rooms/:code?v=<version> : un salon et
 *   sa partie (attente longue comme pour les joueurs), sans en devenir membre ; POST /multi/admin/rooms/:code/close :
 *   le fermer ; POST /multi/admin/rooms/:code/lobby : retour au salon d'attente ;
 *   POST /multi/admin/rooms/:code/members/:id/kick : exclure ; POST /multi/admin/rooms/:code/members/:id/host : nommer chef
 */
const router = Router();
const db = createDb(pool);
const users = new UsersRepository(db);
const pokerBank = createPokerBank(db);
export const rooms = createRooms(undefined, undefined, {bank: pokerBank, closing: () => maintenance.get() !== null});
setInterval(() => rooms.sweep(), 5_000).unref();

const createLimiter = rateLimit({windowMs: 60 * 60 * 1000, limit: 40, standardHeaders: "draft-7", legacyHeaders: false,
    message: {status: "error", message: "Beaucoup de salons d'un coup, réessaie dans un moment"}});
const joinLimiter = rateLimit({windowMs: 10 * 60 * 1000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false,
    message: {status: "error", message: "Trop de tentatives, réessaie dans un moment"}});

const roomToken = (req: Request) => {
    const token = req.headers["x-room-token"];
    return typeof token === "string" && token.length > 0 && token.length < 100 ? token : null;
};

// Joueur connecté : son compte ; invité : le pseudo envoyé
async function identity(req: Request): Promise<Identity> {
    const userId = peekUserId(req);
    if (userId) {
        const user = await users.findByUuid(userId);
        if (user) return {userId, name: user.username, avatar: user.avatar, dice: user.dice_skin ?? null, marks: user.mark_style ?? null, discs: user.disc_style ?? null};
    }
    const name = cleanName((req.body as { name?: unknown } | undefined)?.name);
    if (!name) throw new RoomError(`Choisis un pseudo de ${NAME_MIN} à ${NAME_MAX} caractères (lettres, chiffres, espaces)`);
    return {userId: null, name};
}

function codeParam(req: Request): string {
    const code = cleanCode(routeParam(req.params, "code"));
    if (!code) throw new RoomError("Ce salon n'existe pas ou a été fermé", 404);
    return code;
}

// `?v=<version>` : attend une version plus récente du salon ; false si la requête a été abandonnée entre-temps
async function waitForVersion(req: Request, res: Response, code: string): Promise<boolean> {
    const v = Number(req.query.v);
    if (!Number.isInteger(v)) return true;
    const controller = new AbortController();
    const abort = () => controller.abort();
    res.on("close", abort);
    await rooms.wait(code, v, controller.signal);
    res.off("close", abort);
    return !controller.signal.aborted;
}

function fail(res: Response, err: unknown) {
    if (!(err instanceof RoomError)) throw err;
    res.status(err.status).json({status: "error", message: err.message});
}

router.post("/rooms", createLimiter, asyncHandler(async (req, res) => {
    try {
        const game = (req.body as { game?: unknown } | undefined)?.game;
        if (!isRoomGame(game)) throw new RoomError("Jeu inconnu");
        res.status(201).json({status: "ok", data: rooms.create(game, await identity(req))});
    } catch (err) {
        fail(res, err);
    }
}));

router.post("/rooms/:code/join", joinLimiter, asyncHandler(async (req, res) => {
    try {
        const code = codeParam(req);
        res.status(200).json({status: "ok", data: rooms.join(code, await identity(req), roomToken(req))});
    } catch (err) {
        fail(res, err);
    }
}));

router.get("/rooms/:code", asyncHandler(async (req, res) => {
    try {
        const code = codeParam(req);
        if (!await waitForVersion(req, res, code)) return;
        res.setHeader("Cache-Control", "no-store");
        res.status(200).json({status: "ok", data: rooms.view(code, roomToken(req))});
    } catch (err) {
        fail(res, err);
    }
}));

router.post("/rooms/:code/play", (req, res) => {
    try {
        rooms.play(codeParam(req), roomToken(req), (req.body as { move?: unknown } | undefined)?.move);
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
});

router.post("/rooms/:code/game", (req, res) => {
    try {
        const game = (req.body as { game?: unknown } | undefined)?.game;
        if (!isRoomGame(game)) throw new RoomError("Jeu inconnu");
        rooms.choose(codeParam(req), roomToken(req), game);
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
});

router.post("/rooms/:code/settings", (req, res) => {
    try {
        rooms.configure(codeParam(req), roomToken(req), (req.body as { settings?: unknown } | undefined)?.settings);
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
});

router.post("/rooms/:code/stake", asyncHandler(async (req, res) => {
    try {
        const cave = (req.body as { cave?: unknown } | undefined)?.cave ?? null;
        // le compte du membre du salon, celui qui paiera, et non celui de la requête
        const userId = rooms.accountOf(codeParam(req), roomToken(req));
        if (cave !== null && userId) {
            if (isGhost(userId)) throw new RoomError("Quitte le mode admin pour jouer des crédits");
            const days = await pokerBank.daysLeft(userId);
            if (days > 0) throw new RoomError(`Ton compte est trop récent pour miser des crédits, reviens dans ${days} jour${days > 1 ? "s" : ""}`, 403);
        }
        rooms.stake(codeParam(req), roomToken(req), cave);
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
}));

router.post("/rooms/:code/start", asyncHandler(async (req, res) => {
    try {
        await rooms.launch(codeParam(req), roomToken(req));
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
}));

router.post("/rooms/:code/swap", (req, res) => {
    try {
        const body = req.body as { player?: unknown; spectator?: unknown } | undefined;
        rooms.swap(codeParam(req), roomToken(req), body?.player, body?.spectator);
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
});

router.post("/rooms/:code/lobby", (req, res) => {
    try {
        rooms.lobby(codeParam(req), roomToken(req));
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
});

router.post("/rooms/:code/bots", (req, res) => {
    try {
        const level = (req.body as { level?: unknown } | undefined)?.level;
        if (!isBotLevel(level)) throw new RoomError("Niveau de robot inconnu");
        rooms.addBot(codeParam(req), roomToken(req), level);
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
});

router.post("/rooms/:code/bots/:id/remove", (req, res) => {
    try {
        rooms.removeBot(codeParam(req), roomToken(req), routeParam(req.params, "id"));
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
});

router.post("/rooms/:code/leave", (req, res) => {
    try {
        rooms.leave(codeParam(req), roomToken(req));
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
});

// Administrateur
const admin = Router();
admin.use(requireAuth, requireAdmin(db));

admin.get("/rooms", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({status: "ok", data: rooms.adminList()});
});

admin.get("/rooms/:code", asyncHandler(async (req, res) => {
    try {
        const code = codeParam(req);
        if (!await waitForVersion(req, res, code)) return;
        res.setHeader("Cache-Control", "no-store");
        res.status(200).json({status: "ok", data: rooms.adminView(code)});
    } catch (err) {
        fail(res, err);
    }
}));

const adminAction = (path: string, action: (req: Request) => void) => admin.post(path, (req, res) => {
    try {
        action(req);
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
});

adminAction("/rooms/:code/close", req => rooms.adminClose(codeParam(req)));
adminAction("/rooms/:code/lobby", req => rooms.adminLobby(codeParam(req)));
adminAction("/rooms/:code/members/:id/kick", req => rooms.adminKick(codeParam(req), routeParam(req.params, "id")));
adminAction("/rooms/:code/members/:id/host", req => rooms.adminHost(codeParam(req), routeParam(req.params, "id")));

router.use("/admin", admin);

export default router;

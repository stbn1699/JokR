import {Router, type Request, type Response} from "express";
import {rateLimit} from "express-rate-limit";
import {pool} from "../db/pool.js";
import {createDb} from "../db/kysely.js";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import {type AuthLocals, requireAuth} from "../middleware/auth.js";
import {routeParam} from "../utils/validation.js";
import {UsersRepository} from "../repository/Users.repository.js";
import {FriendsRepository} from "../repository/Friends.repository.js";
import {QuizzRepository} from "../repository/Quizz.repository.js";
import {QuizzThemesRepository} from "../repository/QuizzThemes.repository.js";
import {QuizzGamesRepository} from "../repository/QuizzGames.repository.js";
import {playableCategories, resolveTopics} from "../services/quizzSelection.js";
import {cleanCode, createQuizzRooms, type Identity, RoomError} from "../services/quizzRooms.js";
import {createPokerBank} from "../services/pokerBank.js";
import {maintenance} from "../services/maintenance.js";
import {isGhost} from "../services/adminMode.js";
import {attackKey, dealQuestion} from "../utils/quizzAttack.js";

/*
 * Salons multi du Quizz (voir services/quizzRooms.ts ; JWT pour tout).
 * - GET /quizz/rooms : mes salons et les invitations reçues
 * - POST /quizz/rooms { themes? } : nouveau salon, j'en suis l'admin ({ code })
 * - POST /quizz/rooms/:code/join : entrer
 * - GET /quizz/rooms/:code?v=<version> : le salon ; avec `v`, attend (jusqu'à 25 s) une version plus récente
 * - POST /quizz/rooms/:code/leave : quitter
 * - POST /quizz/rooms/:code/invite { friend } : inviter un·e ami·e (notification « quizz_room »)
 * - POST /quizz/rooms/:code/propose { action: "add" | "remove", topicId } : proposer un thème
 * - Admin : POST /quizz/rooms/:code/themes { themes } ; POST /quizz/rooms/:code/rounds { rounds } ;
 *   POST /quizz/rooms/:code/proposals/:id { accept } ; POST /quizz/rooms/:code/kick { member } ;
 *   POST /quizz/rooms/:code/target { target } ; POST /quizz/rooms/:code/bet { bet } ; POST /quizz/rooms/:code/start
 * - POST /quizz/rooms/:code/stake { bet } : accepter la mise de la prochaine partie (null : changer d'avis)
 * - POST /quizz/rooms/:code/answer { round, index, ms } : réponse à la question en cours
 */
const router = Router();
const db = createDb(pool);
const users = new UsersRepository(db);
const friends = new FriendsRepository(db);
const quizz = new QuizzRepository(db);
const themesRepo = new QuizzThemesRepository(db);
const games = new QuizzGamesRepository(db);

const bank = createPokerBank(db);

export const quizzRooms = createQuizzRooms({
    draw: async (topicIds, count) => {
        const categories = await playableCategories(themesRepo);
        const ids = topicIds.filter(id => categories[id]);
        return (await quizz.draw(ids, count)).map(q => ({...dealQuestion(q), category: categories[q.topic]!}));
    },
    save: (key, questions, players) => games.saveRoomGame(key, questions, players),
    key: themes => attackKey(themes),
    bank,
    closing: () => maintenance.get() !== null,
});
setInterval(() => quizzRooms.sweep(), 5_000).unref();

const createLimiter = rateLimit({windowMs: 60 * 60 * 1000, limit: 40, standardHeaders: "draft-7", legacyHeaders: false,
    message: {status: "error", message: "Beaucoup de salons d'un coup, réessaie dans un moment"}});
const inviteLimiter = rateLimit({windowMs: 10 * 60 * 1000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false,
    message: {status: "error", message: "Beaucoup d'invitations d'un coup, réessaie dans un moment"}});

async function identity(userId: string): Promise<Identity> {
    const user = await users.findByUuid(userId);
    if (!user) throw new RoomError("Compte introuvable", 401);
    return {userId, name: user.username, avatar: user.avatar, level: user.user_level};
}

function codeParam(req: Request): string {
    const code = cleanCode(routeParam(req.params, "code"));
    if (!code) throw new RoomError("Ce salon n'existe pas ou a été fermé", 404);
    return code;
}

function fail(res: Response, err: unknown) {
    if (!(err instanceof RoomError)) throw err;
    res.status(err.status).json({status: "error", message: err.message});
}

// Route d'un salon : erreurs du salon renvoyées telles quelles
const handle = (fn: (req: Request, res: Response<unknown, AuthLocals>, userId: string) => Promise<unknown> | unknown) =>
    asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
        try {
            const data = await fn(req, res, res.locals.userId!);
            if (!res.headersSent) res.status(200).json({status: "ok", data: data ?? null});
        } catch (err) {
            fail(res, err);
        }
    });

const body = (req: Request) => (req.body ?? {}) as Record<string, unknown>;

router.use(requireAuth);

router.get("/", handle((_req, _res, userId) => quizzRooms.mine(userId)));

router.post("/", createLimiter, handle(async (req, res, userId) => {
    const raw = body(req).themes;
    let themes: string[] = [];
    if (Array.isArray(raw) && raw.length > 0) {
        const topics = await resolveTopics(themesRepo, raw);
        if (typeof topics === "string") throw new RoomError(topics);
        themes = topics.ids;
    }
    res.status(201).json({status: "ok", data: quizzRooms.create(await identity(userId), themes)});
}));

router.post("/:code/join", handle(async (req, _res, userId) => quizzRooms.join(codeParam(req), await identity(userId))));

router.get("/:code", handle(async (req, res, userId) => {
    const code = codeParam(req);
    const v = Number(req.query.v);
    if (Number.isInteger(v)) {
        const controller = new AbortController();
        const abort = () => controller.abort();
        res.on("close", abort);
        await quizzRooms.wait(code, v, controller.signal);
        res.off("close", abort);
        if (controller.signal.aborted) return;
    }
    res.setHeader("Cache-Control", "no-store");
    return quizzRooms.view(code, userId);
}));

router.post("/:code/leave", handle((req, _res, userId) => quizzRooms.leave(codeParam(req), userId)));

router.post("/:code/invite", inviteLimiter, handle(async (req, _res, userId) => {
    const code = codeParam(req);
    const name = body(req).friend;
    const friendId = typeof name === "string" ? await friends.findUserId(name) : undefined;
    if (!friendId || await friends.relation(userId, friendId) !== "friends") throw new RoomError("Tu ne peux inviter que tes ami·e·s");
    const room = quizzRooms.invite(code, userId, friendId);
    const me = await identity(userId);
    const data = JSON.stringify({code, from: {username: me.name, avatar: me.avatar, level: me.level}, members: room.members});
    // nouvelle ligne à chaque invitation (le push part à l'insertion) : l'ancienne invitation au même salon est remplacée
    await db.deleteFrom("notifications").where("user_id", "=", friendId).where("kind", "=", "quizz_room").where("ref", "=", code).execute();
    await db.insertInto("notifications").values({user_id: friendId, kind: "quizz_room", ref: code, data}).execute();
}));

router.post("/:code/propose", handle(async (req, _res, userId) => {
    const {action, topicId} = body(req);
    const topics = await resolveTopics(themesRepo, [topicId]);
    if (typeof topics === "string") throw new RoomError(topics);
    quizzRooms.propose(codeParam(req), userId, action, topics.ids[0]!);
}));

router.post("/:code/themes", handle(async (req, _res, userId) => {
    const raw = body(req).themes;
    let themes: string[] = [];
    if (Array.isArray(raw) && raw.length > 0) {
        const topics = await resolveTopics(themesRepo, raw);
        if (typeof topics === "string") throw new RoomError(topics);
        themes = topics.ids;
    }
    quizzRooms.setThemes(codeParam(req), userId, themes);
}));

router.post("/:code/rounds", handle((req, _res, userId) => quizzRooms.setRounds(codeParam(req), userId, body(req).rounds)));

router.post("/:code/target", handle((req, _res, userId) => quizzRooms.setTarget(codeParam(req), userId, body(req).target)));

router.post("/:code/bet", handle((req, _res, userId) => quizzRooms.setBet(codeParam(req), userId, body(req).bet)));

router.post("/:code/stake", handle(async (req, _res, userId) => {
    const bet = body(req).bet ?? null;
    if (bet !== null) {
        if (isGhost(userId)) throw new RoomError("Quitte le mode admin pour jouer des crédits");
        const days = await bank.daysLeft(userId);
        if (days > 0) throw new RoomError(`Ton compte est trop récent pour miser des crédits, reviens dans ${days} jour${days > 1 ? "s" : ""}`, 403);
    }
    quizzRooms.stake(codeParam(req), userId, bet);
}));

router.post("/:code/proposals/:id", handle((req, _res, userId) =>
    quizzRooms.decide(codeParam(req), userId, String(req.params.id), body(req).accept === true)));

router.post("/:code/kick", handle((req, _res, userId) => quizzRooms.kick(codeParam(req), userId, String(body(req).member ?? ""))));

router.post("/:code/start", handle((req, _res, userId) => quizzRooms.start(codeParam(req), userId)));

router.post("/:code/answer", handle((req, _res, userId) => {
    const {round, index, ms} = body(req);
    quizzRooms.answer(codeParam(req), userId, round, index, ms);
}));

export default router;

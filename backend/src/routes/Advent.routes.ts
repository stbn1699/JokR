import {Router, type Request, type Response} from "express";
import {pool} from "../db/pool.js";
import {createDb} from "../db/kysely.js";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import {requireAuth, type AuthLocals} from "../middleware/auth.js";
import {isAdmin} from "../middleware/admin.js";
import {AdventRepository} from "../repository/Advent.repository.js";
import {ADVENT_DAY_COUNT, ADVENT_YEAR, adventActive, adventEnded, adventPromoted, adventReward, adventUnlocked} from "../utils/advent.js";
import {dailyDate, nextDailyChange} from "../utils/dailyDate.js";

/*
 * Calendrier de l'avent 2026 (JWT requis, voir backend/src/utils/advent.ts) : une case de plus chaque jour du 1er au
 * 24 décembre (heure de Paris), les cases oubliées s'ouvrent jusqu'au 31.
 * - GET /advent → { year, active, ended, promoted, unlocked, admin, nextAt, opened: [{ day, credits, xp, item }] }
 *   (unlocked : cases ouvrables aujourd'hui, 0 hors de décembre 2026 ; ended : après le 31 décembre ; promoted : bouton
 *   du header, du 1er au 25 décembre ; nextAt : minuit, prochaine case)
 * - POST /advent/:day → { day, gift: { credits, xp, item }, credits, level, xp } (solde, niveau et XP après la case) ;
 *   403 si la case n'est pas encore ouvrable, 409 si elle est déjà ouverte.
 *   Administrateurs : toutes les cases s'ouvrent, quel que soit le jour (et hors de décembre).
 *   Mode admin : la case s'ouvre autant qu'on veut, sans rien donner ni enregistrer.
 * - DELETE /advent (administrateurs) : referme toutes ses cases de l'année, pour les rouvrir ; les objets restent.
 */
const router = Router();
const db = createDb(pool);
const advent = new AdventRepository(db);

const creditsOf = async (userId: string) =>
    (await db.selectFrom("users").select("credits").where("id", "=", userId).executeTakeFirst())?.credits ?? 0;

router.use(requireAuth);

router.get("/", asyncHandler(async (_req: Request, res: Response<unknown, AuthLocals>) => {
    const now = new Date();
    const date = dailyDate(now);
    const [opened, admin] = await Promise.all([
        res.locals.ghost ? [] : advent.openings(res.locals.userId!, ADVENT_YEAR),
        isAdmin(db, res.locals.userId!),
    ]);
    res.status(200).json({status: "ok", data: {
        year: ADVENT_YEAR, active: adventActive(date), ended: adventEnded(date), promoted: adventPromoted(date),
        unlocked: adventUnlocked(date), admin, nextAt: nextDailyChange(now).getTime(), opened,
    }});
}));

router.post("/:day", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    const day = Number(req.params.day);
    const reward = adventReward(day);
    if (!reward) return void res.status(404).json({status: "error", message: `Il n'y a que ${ADVENT_DAY_COUNT} cases`});
    const userId = res.locals.userId!;
    const date = dailyDate();

    // mode admin : la case s'ouvre à volonté, mais rien n'est donné ni enregistré
    if (res.locals.ghost) {
        const gift = {credits: reward.credits ?? 0, xp: reward.xp ?? 0, item: reward.item ?? null};
        return void res.status(200).json({status: "ok", data: {day, gift, credits: await creditsOf(userId), level: null, xp: null}});
    }

    if (day > adventUnlocked(date) && !await isAdmin(db, userId)) {
        const message = adventActive(date) ? `Patience ! Cette case s'ouvre le ${day} décembre`
            : adventEnded(date) ? `Le calendrier de l'avent ${ADVENT_YEAR} est terminé` : "Le calendrier de l'avent n'ouvre qu'en décembre";
        return void res.status(403).json({status: "error", message});
    }

    const result = await advent.open(userId, ADVENT_YEAR, day, reward);
    if (!result.ok) {
        return void res.status(result.reason === "opened" ? 409 : 404).json({status: "error",
            message: result.reason === "opened" ? "Tu as déjà ouvert cette case" : "Compte introuvable"});
    }
    res.status(200).json({status: "ok", data: {day, gift: result.gift, credits: result.credits, level: result.level, xp: result.xp}});
}));

router.delete("/", asyncHandler(async (_req: Request, res: Response<unknown, AuthLocals>) => {
    const userId = res.locals.userId!;
    if (!await isAdmin(db, userId)) return void res.status(403).json({status: "error", message: "Accès réservé à l'administrateur"});
    const closed = await advent.reset(userId, ADVENT_YEAR);
    res.status(200).json({status: "ok", data: {closed}});
}));

export default router;

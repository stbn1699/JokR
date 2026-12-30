import {Router, type Request, type Response} from "express";
import {pool} from "../db/pool.js";
import {createDb} from "../db/kysely.js";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import {requireAuth, type AuthLocals} from "../middleware/auth.js";
import {isAdmin} from "../middleware/admin.js";
import {RecapRepository} from "../repository/Recap.repository.js";
import {QuizzThemesRepository} from "../repository/QuizzThemes.repository.js";
import {type Recap, RECAP_GIFT, RECAP_YEAR, recapInMenu, recapOpen, recapPromoted} from "../utils/recap.js";
import {QUIZZ_TOPIC_NAMES} from "../utils/quizz.js";
import {createMemo} from "../utils/memo.js";
import {dailyDate} from "../utils/dailyDate.js";

/*
 * Récap de l'année (JWT requis, voir utils/recap.ts) : ouvert le 1er janvier suivant à minuit, heure de Paris.
 * - GET /recap → { year, open, promoted, inMenu, eligible, preview, gift: { credits, claimed } }
 *   (promoted : carte en tête des pages de jeux, jusqu'au 10 janvier ; inMenu : entrée du menu du compte ; eligible : le
 *   joueur a joué dans l'année ; preview : pas encore ouvert, mais visible par les administrateurs avec les chiffres du
 *   moment, sans cadeau)
 * - GET /recap/:year → le récap du joueur (Recap) ; 403 avant l'ouverture, 404 pour une autre année
 * - POST /recap/:year/gift → { credits } (nouveau solde) ; 409 si le cadeau est déjà pris.
 *   Mode admin : rien n'est donné.
 */
const router = Router();
const db = createDb(pool);
const themes = new QuizzThemesRepository(db);
const recaps = new RecapRepository(db, async id => QUIZZ_TOPIC_NAMES[id] ?? await themes.approvedName(id) ?? id);

// L'année est finie : ses chiffres ne bougent plus, le récap est gardé une heure (pseudo ou amitié qui changent)
const HOUR_MS = 60 * 60 * 1000;
const recapMemo = createMemo<Recap | null>(2000, HOUR_MS);
const everyoneMemo = createMemo<number>(1, HOUR_MS);

const knownYear = (req: Request) => req.params.year === String(RECAP_YEAR);

router.use(requireAuth);

router.get("/", asyncHandler(async (_req: Request, res: Response<unknown, AuthLocals>) => {
    const userId = res.locals.userId!;
    const date = dailyDate();
    const open = recapOpen(date);
    const [eligible, claimed, admin] = await Promise.all([
        recaps.eligible(userId), recaps.giftClaimed(userId), open ? false : isAdmin(db, userId),
    ]);
    res.status(200).json({status: "ok", data: {
        year: RECAP_YEAR, open, promoted: recapPromoted(date), inMenu: recapInMenu(date), eligible, preview: admin,
        gift: {credits: RECAP_GIFT, claimed},
    }});
}));

router.get("/:year", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    if (!knownYear(req)) return void res.status(404).json({status: "error", message: "Pas de récap pour cette année"});
    const userId = res.locals.userId!;
    const open = recapOpen(dailyDate());
    if (!open && !await isAdmin(db, userId)) {
        return void res.status(403).json({status: "error", message: `Ton récap ${RECAP_YEAR} s'ouvre le 1er janvier à minuit`});
    }
    const load = async () => recaps.load(userId, await (open ? everyoneMemo("all", () => recaps.everyone()) : recaps.everyone()));
    // avant l'ouverture (administrateurs), les chiffres du moment : rien n'est gardé
    const recap = await (open ? recapMemo(userId, load) : load());
    if (!recap) return void res.status(404).json({status: "error", message: "Compte introuvable"});
    res.status(200).json({status: "ok", data: recap});
}));

router.post("/:year/gift", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    if (!knownYear(req)) return void res.status(404).json({status: "error", message: "Pas de récap pour cette année"});
    const userId = res.locals.userId!;
    if (!recapOpen(dailyDate())) return void res.status(403).json({status: "error", message: "Le cadeau s'ouvre avec le récap, le 1er janvier"});
    if (res.locals.ghost) return void res.status(403).json({status: "error", message: "En mode admin, le cadeau n'est pas donné"});
    if (!await recaps.eligible(userId)) {
        return void res.status(403).json({status: "error", message: `Ce cadeau est pour celles et ceux qui ont joué en ${RECAP_YEAR}`});
    }
    const result = await recaps.claimGift(userId);
    if (!result.ok) {
        return void res.status(result.reason === "claimed" ? 409 : 404).json({status: "error",
            message: result.reason === "claimed" ? "Tu as déjà pris ce cadeau" : "Compte introuvable"});
    }
    res.status(200).json({status: "ok", data: {credits: result.credits}});
}));

export default router;

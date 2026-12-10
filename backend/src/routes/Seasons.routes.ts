import {Router, type Request, type Response} from "express";
import {pool} from "../db/pool.js";
import {createDb} from "../db/kysely.js";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import {requireAuth, type AuthLocals} from "../middleware/auth.js";
import {SeasonsRepository} from "../repository/Seasons.repository.js";
import {seasonAt} from "../utils/seasons.js";
import {dailyDate} from "../utils/dailyDate.js";

/*
 * Saison en cours et passe de saison (JWT requis, voir backend/src/utils/seasons.ts). Les règles (dates, teintes,
 * récompenses de chaque niveau) sont communes au site : seule la progression du joueur vient d'ici.
 * - GET /seasons/current → { season: null } entre deux saisons, sinon
 *   { season: id, level, xp, rewardedLevel, bonusSpins, credits, rewards: [{ level, credits, spins, item }] }
 *   (credits : solde après les récompenses remises)
 *   rewards : récompenses remises par cet appel (niveaux atteints avant, par exemple avec l'XP reprise depuis le
 *   début de la saison) ; rewardedLevel : dernier niveau dont la récompense est remise.
 *   Mode admin : rien n'est remis ni enregistré (niveau 1).
 */
const router = Router();
const db = createDb(pool);
const seasons = new SeasonsRepository(db);

router.use(requireAuth);

router.get("/current", asyncHandler(async (_req: Request, res: Response<unknown, AuthLocals>) => {
    const season = seasonAt(dailyDate());
    if (!season) return void res.status(200).json({status: "ok", data: {season: null}});
    if (res.locals.ghost) {
        return void res.status(200).json({status: "ok", data: {season: season.id, level: 1, xp: 0, rewardedLevel: 1, bonusSpins: 0, credits: null, rewards: []}});
    }
    const page = await seasons.page(res.locals.userId!, season.id);
    res.status(200).json({status: "ok", data: {season: season.id, ...page}});
}));

export default router;

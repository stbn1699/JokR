import {Router, type Request, type Response} from "express";
import {pool} from "../db/pool.js";
import {createDb} from "../db/kysely.js";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import {requireAuth, type AuthLocals} from "../middleware/auth.js";
import {SeasonsRepository} from "../repository/Seasons.repository.js";
import {SeasonLevelsRepository} from "../repository/SeasonLevels.repository.js";
import {LevelsRepository} from "../repository/Levels.repository.js";
import {LEVEL_GAMES} from "../utils/levels.js";
import {isSlotHidden, isSlotPlayable, isWorldOpen, SEASON_GAMES, SEASON_WORLDS, seasonSlot, seasonSlots, worldProgress} from "../utils/seasonLevels.js";
import {isPuzzleGame} from "../services/puzzleGames.js";
import {openPuzzle} from "../services/puzzleSaves.js";
import {routeParam} from "../utils/validation.js";
import {tracker} from "../services/tracker.js";
import {SEASON_MAX_LEVEL, seasonAt} from "../utils/seasons.js";
import {dailyDate} from "../utils/dailyDate.js";

/*
 * Saison en cours et passe de saison (JWT requis, voir backend/src/utils/seasons.ts). Les règles (dates, teintes,
 * récompenses de chaque niveau) sont communes au site : seule la progression du joueur vient d'ici.
 * - GET /seasons/current → { season: null } entre deux saisons, sinon
 *   { season: id, level, xp, claimed: [niveaux dont la récompense est récupérée], bonusSpins, credits }.
 *   Les récompenses des niveaux atteints attendent dans le passe : le joueur clique dessus pour les récupérer.
 *   Mode admin : rien n'est enregistré (niveau 1).
 * - POST /seasons/claim { level? } → la même page, plus rewards: [{ level, credits, spins, tickets, xp, item }]
 *   (récompenses récupérées par cet appel ; credits : solde après). level : un niveau atteint et pas encore
 *   récupéré ; absent : toutes celles qui attendent (« Tout récupérer »). 400 si level n'est pas un niveau du passe.
 * - GET /seasons/levels → { season: null } entre deux saisons, sinon les 200 niveaux de saison (utils/seasonLevels.ts) :
 *   { season, worlds: [{ world, open, done }], slots: [{ slot, world, index, boss, game, size, hints, done, bestMs,
 *   playable }], learn: [jeux dont le joueur n'a pas fini le tutoriel] }. Les niveaux se font dans l'ordre : un niveau
 *   ni réussi ni jouable est caché (game, size et hints à null ; tout est visible en mode admin).
 * - POST /seasons/levels/:slot/start → { date: "", alreadyDone: false, gameId, grid, size, emptyCells } (comme un niveau
 *   du mode Niveaux) ; 403 si le niveau n'est pas encore jouable. La partie se valide comme une partie normale du jeu,
 *   qui enregistre le niveau de saison (services/levelWin.ts).
 */
const router = Router();
const db = createDb(pool);
const seasons = new SeasonsRepository(db);
const seasonLevels = new SeasonLevelsRepository(db);
const levels = new LevelsRepository(db);

// Niveaux de saison réussis par le joueur (mode admin : aucun)
const doneSlots = async (res: Response<unknown, AuthLocals>, seasonId: string) =>
    res.locals.ghost ? [] : await seasonLevels.progress(res.locals.userId!, seasonId);

router.use(requireAuth);

router.get("/current", asyncHandler(async (_req: Request, res: Response<unknown, AuthLocals>) => {
    const season = seasonAt(dailyDate());
    if (!season) return void res.status(200).json({status: "ok", data: {season: null}});
    if (res.locals.ghost) {
        return void res.status(200).json({status: "ok", data: {season: season.id, level: 1, xp: 0, claimed: [], bonusSpins: 0, credits: null}});
    }
    const page = await seasons.page(res.locals.userId!, season.id);
    res.status(200).json({status: "ok", data: {season: season.id, ...page}});
}));

router.post("/claim", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    const season = seasonAt(dailyDate());
    if (!season) return void res.status(404).json({status: "error", message: "Pas de saison en cours"});
    const raw = (req.body as { level?: unknown } | undefined)?.level;
    if (raw !== undefined && (!Number.isInteger(raw) || (raw as number) < 2 || (raw as number) > SEASON_MAX_LEVEL)) {
        return void res.status(400).json({status: "error", message: "Niveau du passe invalide"});
    }
    if (res.locals.ghost) {
        return void res.status(200).json({status: "ok", data: {season: season.id, level: 1, xp: 0, claimed: [], bonusSpins: 0, credits: null, rewards: []}});
    }
    const page = await seasons.claim(res.locals.userId!, season.id, raw as number | undefined);
    res.status(200).json({status: "ok", data: {season: season.id, ...page}});
}));

router.get("/levels", asyncHandler(async (_req: Request, res: Response<unknown, AuthLocals>) => {
    const season = seasonAt(dailyDate());
    if (!season) return void res.status(200).json({status: "ok", data: {season: null}});
    const [progress, summary] = await Promise.all([
        doneSlots(res, season.id),
        res.locals.ghost ? [] : levels.summary(res.locals.userId!),
    ]);
    const best = new Map(progress.map(p => [p.slot, p.bestMs]));
    const done = new Set(best.keys());
    const highest = new Map(summary.map(s => [s.gameCode, s.highest]));
    res.status(200).json({status: "ok", data: {
        season: season.id,
        worlds: Array.from({length: SEASON_WORLDS}, (_, i) => ({world: i + 1, open: isWorldOpen(i + 1, done), done: worldProgress(i + 1, done)})),
        slots: seasonSlots(season.id).map(s => {
            const hidden = !res.locals.ghost && isSlotHidden(s, done);
            return {
                slot: s.slot, world: s.world, index: s.index, boss: s.boss,
                ...hidden ? {game: null, size: null, hints: null}
                    : {game: s.game, ...LEVEL_GAMES[s.game]!.describe(LEVEL_GAMES[s.game]!.levels[s.level - 1])},
                done: done.has(s.slot), bestMs: best.get(s.slot) ?? null, playable: isSlotPlayable(s, done),
            };
        }),
        learn: SEASON_GAMES.filter(code => (highest.get(code) ?? 0) < LEVEL_GAMES[code]!.tutorial),
    }});
}));

router.post("/levels/:slot/start", asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
    const season = seasonAt(dailyDate());
    const slot = season ? seasonSlot(season.id, Number(routeParam(req.params, "slot"))) : undefined;
    if (!season || !slot || !isPuzzleGame(slot.game)) return void res.status(404).json({status: "error", message: "Niveau introuvable"});
    const done = new Set((await doneSlots(res, season.id)).map(p => p.slot));
    // mode admin : tout est jouable
    if (!res.locals.ghost && !isSlotPlayable(slot, done)) {
        const message = isWorldOpen(slot.world, done) ? "Réussis d'abord le niveau précédent" : "Bats d'abord le boss du monde précédent";
        return void res.status(403).json({status: "error", message});
    }
    const game = LEVEL_GAMES[slot.game]!;
    const puzzle = game.levels[slot.level - 1];
    const {size, hints} = game.describe(puzzle);
    const {gameId, grid, elapsedMs, resumed} = await openPuzzle(slot.game, puzzle, {aid: hints, season: {id: season.id, slot: slot.slot}},
        res.locals.ghost ? undefined : res.locals.userId, `season:${season.id}:${slot.slot}`);
    if (!resumed) tracker.started(req, {gameId, gameCode: slot.game, mode: "free", gridSize: size, emptyCells: hints});
    res.status(200).json({status: "ok", data: {date: "", alreadyDone: false, gameId, grid, size, emptyCells: hints, elapsedMs}});
}));

export default router;

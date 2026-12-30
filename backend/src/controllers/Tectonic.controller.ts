import type {Request, Response} from "express";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import {type TectonicService, tectonicLimits} from "../services/Tectonic.service.js";
import {shownTime, type PuzzleStore} from "../services/PuzzleStore.js";
import type {ProgressionService} from "../services/Progression.service.js";
import type {GamesService} from "../services/Games.service.js";
import type {AuthLocals} from "../middleware/auth.js";
import type {DailyService} from "../services/Daily.service.js";
import type {TectonicPuzzle} from "../utils/tectonic.js";
import {routeParam} from "../utils/validation.js";
import {tracker} from "../services/tracker.js";
import type {LevelsRepository} from "../repository/Levels.repository.js";
import {winResult} from "../services/gridWin.js";

const GAME_CODE = "TECTONIC";

/*
 * Contrôleur Tectonic
 * - settings : tailles proposées (5×5 à 8×8), plage de cases à remplir et XP pour chacune
 * - generate : génère une grille, la mémorise et renvoie { gameId, puzzle: { width, height, regions, cells } }
 * - status : grille de départ et temps écoulé d'une partie en cours (pour la reprendre)
 * - validate : vérifie la solution ; si le joueur est connecté (JWT), enregistre la victoire et l'XP.
 *   Chaque partie ne peut être validée qu'une fois.
 */
export function createTectonicController(
    service: TectonicService,
    store: PuzzleStore<TectonicPuzzle>,
    progressionService: ProgressionService,
    gamesService: GamesService,
    dailyService: DailyService,
    levels: LevelsRepository,
) {
    return {
        settings: asyncHandler(async (_req: Request, res: Response) => {
            const baseXp = await gamesService.getBaseXp(GAME_CODE) ?? 0;
            res.status(200).json({status: "ok", data: service.settings(baseXp)});
        }),

        // Body attendu : { size: number (côté : 5 à 8), emptyCells: number }
        generate: asyncHandler(async (req: Request, res: Response) => {
            const {size, emptyCells} = req.body ?? {};
            const limits = Number.isInteger(size) ? tectonicLimits(size) : undefined;

            if (!limits) {
                res.status(400).json({status: "error", message: "Taille de grille non proposée"});
                return;
            }
            if (!Number.isInteger(emptyCells) || emptyCells < limits.minEmptyCells || emptyCells > limits.maxEmptyCells) {
                res.status(400).json({
                    status: "error",
                    message: `Le nombre de cases à remplir doit être compris entre ${limits.minEmptyCells} et ${limits.maxEmptyCells}`,
                });
                return;
            }

            const puzzle = service.generate(size, size * size - emptyCells);
            const gameId = store.create(puzzle, service.countClues(puzzle));
            tracker.started(req, {gameId, gameCode: GAME_CODE, mode: "free", gridSize: size, emptyCells});
            res.status(200).json({status: "ok", data: {gameId, puzzle}});
        }),

        // Partie en cours : grille de départ et temps écoulé (404 si terminée, expirée ou serveur redémarré)
        status: asyncHandler(async (req: Request, res: Response) => {
            const game = store.get(routeParam(req.params, "gameId") ?? "");
            if (!game) {
                res.status(404).json({status: "error", message: "Partie introuvable ou expirée"});
                return;
            }
            res.status(200).json({status: "ok", data: {grid: game.puzzle, elapsedMs: shownTime(game)}});
        }),

        // Body attendu : { gameId: string, values: number[] } (un nombre par case, ligne par ligne)
        validate: asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
            const {gameId, values} = req.body ?? {};

            if (typeof gameId !== "string" || !values) {
                res.status(400).json({status: "error", message: "La partie et la grille sont obligatoires"});
                return;
            }

            const game = store.get(gameId);
            if (!game) {
                res.status(404).json({status: "error", message: "Partie introuvable ou expirée, génère une nouvelle grille"});
                return;
            }

            if (!service.validate(game.puzzle, values)) {
                tracker.failed(gameId);
                res.status(400).json({status: "error", message: "La grille ne respecte pas les règles"});
                return;
            }

            // Partie terminée : temps, XP, crédits, défi du jour et niveaux, comme les autres jeux de grille
            const size = game.puzzle.width;
            const emptyCells = size * size - game.cluesCount;
            const deps = {progression: progressionService, games: gamesService, daily: dailyService, levels};
            const data = await winResult(GAME_CODE, gameId, game, res.locals.userId, deps, {
                store, gridSize: size, emptyCells,
                xp: baseXp => service.computeXp(baseXp, size, emptyCells), credits: () => service.computeCredits(size, emptyCells),
            });
            res.status(200).json({status: "ok", data});
        }),
    };
}

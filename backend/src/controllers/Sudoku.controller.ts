import type {Request, Response} from "express";
import {countClues, SUDOKU_LIMITS, SudokuService} from "../services/Sudoku.service.js";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import type {ProgressionService} from "../services/Progression.service.js";
import type {GamesService} from "../services/Games.service.js";
import type {PuzzleStore} from "../services/PuzzleStore.js";
import type {AuthLocals} from "../middleware/auth.js";
import {DAILY_REWARD_MULTIPLIER, type DailyService} from "../services/Daily.service.js";
import {routeParam} from "../utils/validation.js";
import {tracker} from "../services/tracker.js";
import type {LevelsRepository} from "../repository/Levels.repository.js";
import {recordStoredLevelWin} from "../services/levelWin.js";

const GAME_CODE = "SUDOKU";

/*
 * Contrôleur Sudoku
 * - settings : plage de cases vides proposée et XP gagnée pour chaque valeur
 * - generate : génère une grille, la mémorise côté serveur et renvoie { gameId, grid }
 * - status : grille de départ et temps écoulé d'une partie en cours (pour la reprendre)
 * - validate : vérifie la solution d'une grille générée ; si l'utilisateur est connecté (JWT),
 *   l'XP est calculée et enregistrée côté serveur. Chaque partie ne peut être validée qu'une fois.
 */
export function createSudokuController(
    service: SudokuService,
    store: PuzzleStore<number[][]>,
    progressionService: ProgressionService,
    gamesService: GamesService,
    dailyService: DailyService,
    levels: LevelsRepository,
) {
    const minClues = 81 - SUDOKU_LIMITS.maxEmptyCells;
    const maxClues = 81 - SUDOKU_LIMITS.minEmptyCells;

    return {
        settings: asyncHandler(async (_req: Request, res: Response) => {
            const baseXp = await gamesService.getBaseXp(GAME_CODE) ?? 0;
            res.status(200).json({
                status: "ok",
                data: {...SUDOKU_LIMITS, xpByEmptyCells: service.xpTable(baseXp), creditsByEmptyCells: service.creditsTable()},
            });
        }),

        generate: asyncHandler(async (req: Request, res: Response) => {
            const {cluesCount} = req.body ?? {};

            // Plage limitée à ce que le générateur atteint vite et de façon fiable (voir SUDOKU_LIMITS)
            if (!Number.isInteger(cluesCount) || cluesCount < minClues || cluesCount > maxClues) {
                res.status(400).json({status: "error", message: `Le nombre d'indices doit être compris entre ${minClues} et ${maxClues}`});
                return;
            }

            // call service with timeout
            const timeoutMs = 15000; // 15s
            let timer: NodeJS.Timeout | undefined;
            const timeoutPromise = new Promise<never>((_res, rej) => {
                timer = setTimeout(() => rej(new Error('generation timeout')), timeoutMs);
            });

            let grid: number[][];
            try {
                grid = await Promise.race([service.generate(cluesCount), timeoutPromise]);
            } catch (err) {
                console.error('[Sudoku] generation error or timeout', err);
                res.status(503).json({status: 'error', message: 'La génération de la grille a échoué, réessaie'});
                return;
            } finally {
                clearTimeout(timer);
            }

            const gameId = store.create(grid, countClues(grid));
            tracker.started(req, {gameId, gameCode: GAME_CODE, mode: "free", gridSize: 9, emptyCells: 81 - countClues(grid)});
            res.status(200).json({status: "ok", data: {gameId, grid}});
        }),

        // Partie en cours : grille de départ et temps écoulé (404 si terminée, expirée ou serveur redémarré)
        status: asyncHandler(async (req: Request, res: Response) => {
            const game = store.get(routeParam(req.params, "gameId") ?? "");
            if (!game) {
                res.status(404).json({status: 'error', message: 'Partie introuvable ou expirée'});
                return;
            }
            res.status(200).json({status: 'ok', data: {grid: game.puzzle, elapsedMs: Date.now() - game.createdAt}});
        }),

        // Body attendu : { gameId: string, grid: number[][] }
        validate: asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
            const {gameId, grid} = req.body ?? {};

            if (typeof gameId !== "string" || !grid) {
                res.status(400).json({status: 'error', message: 'La partie et la grille sont obligatoires'});
                return;
            }

            const game = store.get(gameId);
            if (!game) {
                res.status(404).json({status: 'error', message: 'Partie introuvable ou expirée, génère une nouvelle grille'});
                return;
            }

            if (!service.validate(grid) || !service.respectsClues(game.puzzle, grid)) {
                tracker.failed(gameId);
                res.status(400).json({status: 'error', message: 'La grille ne respecte pas les règles'});
                return;
            }

            // Partie terminée : on la retire tout de suite pour empêcher une double validation
            store.delete(gameId);

            // Temps mesuré par le serveur (de la génération à la validation)
            const durationMs = Date.now() - game.createdAt;
            tracker.finished(gameId, durationMs, res.locals.userId);

            // Invité : grille valide mais pas d'XP
            const userId = res.locals.userId;
            if (!userId) {
                res.status(200).json({status: 'ok', data: {xp: undefined, durationMs}});
                return;
            }

            // Mode Niveaux : réussite enregistrée ; un niveau déjà réussi ne rapporte plus rien
            if (game.level || game.season) {
                const data = await recordStoredLevelWin(levels, progressionService, GAME_CODE, game, userId, durationMs, async () => {
                    const baseXp = await gamesService.getBaseXp(GAME_CODE) ?? 0;
                    return {xp: service.computeXp(baseXp, game.cluesCount), credits: service.computeCredits(81 - game.cluesCount), gridSize: 9, emptyCells: 81 - game.cluesCount};
                });
                res.status(200).json({status: "ok", data});
                return;
            }

            // Défi du jour : une seule réussite compte par jour (pas d'XP pour les suivantes)
            const daily = game.daily ? await dailyService.recordResult(GAME_CODE, game.daily, userId, durationMs) : undefined;
            if (daily && !daily.counted) {
                res.status(200).json({status: 'ok', data: {xp: undefined, durationMs, daily}});
                return;
            }

            // XP calculée uniquement côté serveur, à partir du nombre réel d'indices de la grille
            const baseXp = await gamesService.getBaseXp(GAME_CODE) ?? 0;
            // Défi du jour (réussite qui compte) : XP et crédits doublés
            const multiplier = daily?.counted ? DAILY_REWARD_MULTIPLIER : 1;
            const xp = service.computeXp(baseXp, game.cluesCount) * multiplier;
            const credits = service.computeCredits(81 - game.cluesCount) * multiplier;

            const {personalBest, xp: xpWon, credits: creditsWon, streak} = await progressionService.recordWin(userId, GAME_CODE, xp, {
                gridSize: 9,
                emptyCells: 81 - game.cluesCount,
                durationMs,
            }, credits);

            res.status(200).json({status: 'ok', data: {xp: xpWon, credits: creditsWon, rewardMultiplier: multiplier, durationMs, personalBest, streak, daily}});
        })
    };
}

import {shownTime} from "../services/PuzzleStore.js";
import {randomInt} from "node:crypto";
import type {Request, Response} from "express";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import type {AuthLocals} from "../middleware/auth.js";
import type {GamesService} from "../services/Games.service.js";
import type {ProgressionService} from "../services/Progression.service.js";
import type {DailyService} from "../services/Daily.service.js";
import {mastermindStore} from "../services/stores.js";
import {tracker} from "../services/tracker.js";
import {gridWinResult} from "../services/gridWin.js";
import {routeParam} from "../utils/validation.js";
import {wordSettings} from "../utils/words.js";
import {
    isMastermindGuess, MASTERMIND_DEFAULT_SIZE, MASTERMIND_EXTRA_GUESS_PENALTY_MS, MASTERMIND_SIZES, mastermindCredits, mastermindXp,
    type MastermindPuzzle, generateMastermind, scoreMastermind,
} from "../utils/mastermind.js";

const GAME_CODE = "MASTERMIND";

// Ce que le joueur voit d'une partie : jamais la combinaison à trouver
const publicMastermind = ({size, colors, maxAttempts, guesses}: MastermindPuzzle) => ({size, colors, maxAttempts, guesses});

const badRequest = (res: Response, message: string) => void res.status(400).json({status: "error", message});
const gameNotFound = (res: Response) => void res.status(404).json({status: "error", message: "Partie introuvable ou expirée, lance une nouvelle partie"});

/*
 * Contrôleur Mastermind (partie libre ; défis du jour et entre ami·e·s via gridGames.ts)
 * - settings : nombres de pions, de couleurs et XP de chaque réglage
 * - generate { size: pions, amount: couleurs }, games/:gameId pour reprendre une partie
 * - guess { gameId, colors } : bien placés et mal placés ; la combinaison n'est révélée qu'à la fin
 */
export function createMastermindController(progression: ProgressionService, games: GamesService, daily: DailyService) {
    const deps = {progression, games, daily};

    return {
        settings: asyncHandler(async (_req: Request, res: Response) => {
            const baseXp = await games.getBaseXp(GAME_CODE) ?? 0;
            const data = wordSettings(MASTERMIND_DEFAULT_SIZE, MASTERMIND_SIZES, (size, colors) => mastermindXp(baseXp, size, colors), mastermindCredits);
            res.status(200).json({status: "ok", data});
        }),

        generate: asyncHandler(async (req: Request, res: Response) => {
            const {size, amount} = req.body ?? {};
            const limits = MASTERMIND_SIZES.find(s => s.size === size);
            if (!limits || !Number.isInteger(amount) || amount < limits.min || amount > limits.max) return badRequest(res, "Réglages de partie non proposés");
            const puzzle = generateMastermind(size, amount, max => randomInt(max));
            const gameId = mastermindStore.create(puzzle, amount);
            tracker.started(req, {gameId, gameCode: GAME_CODE, mode: "free", gridSize: size, emptyCells: amount});
            res.status(200).json({status: "ok", data: {gameId, puzzle: publicMastermind(puzzle)}});
        }),

        status: asyncHandler(async (req: Request, res: Response) => {
            const game = mastermindStore.get(routeParam(req.params, "gameId") ?? "");
            if (!game) return gameNotFound(res);
            res.status(200).json({status: "ok", data: {grid: publicMastermind(game.puzzle), elapsedMs: shownTime(game)}});
        }),

        // Body : { gameId, colors } ; une combinaison déjà essayée ne coûte pas d'essai
        guess: asyncHandler(async (req: Request, res: Response<unknown, AuthLocals>) => {
            const {gameId, colors} = req.body ?? {};
            if (typeof gameId !== "string") return badRequest(res, "La partie est obligatoire");
            const game = mastermindStore.get(gameId);
            if (!game) return gameNotFound(res);

            const {puzzle} = game;
            if (!isMastermindGuess(puzzle.size, puzzle.colors, colors)) return badRequest(res, `Choisis une couleur pour chacun des ${puzzle.size} pions`);
            if (puzzle.guesses.some(g => g.colors.every((c, i) => c === colors[i]))) return badRequest(res, "Tu as déjà essayé cette combinaison");

            const score = scoreMastermind(puzzle.secret, colors);
            puzzle.guesses.push({colors: [...colors], ...score});

            if (score.placed === puzzle.size) {
                const result = await gridWinResult(GAME_CODE, gameId, game, res.locals.userId, deps);
                return void res.status(200).json({status: "ok", data: {...score, state: "won", secret: puzzle.secret, result}});
            }
            if (puzzle.guesses.length >= puzzle.maxAttempts && puzzle.forgiving) {
                // Défis : la combinaison est connue d'avance, une partie perdue se rejouerait en la connaissant.
                // On continue, mais chaque essai en trop ajoute du temps.
                game.playedMs += MASTERMIND_EXTRA_GUESS_PENALTY_MS;
                return void res.status(200).json({status: "ok", data: {...score, state: "playing", penaltyMs: MASTERMIND_EXTRA_GUESS_PENALTY_MS}});
            }
            if (puzzle.guesses.length >= puzzle.maxAttempts) {
                mastermindStore.delete(gameId);
                tracker.failed(gameId);
                return void res.status(200).json({status: "ok", data: {...score, state: "lost", secret: puzzle.secret}});
            }
            res.status(200).json({status: "ok", data: {...score, state: "playing"}});
        }),
    };
}

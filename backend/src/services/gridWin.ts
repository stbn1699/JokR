import type {Response} from "express";
import type {AuthLocals} from "../middleware/auth.js";
import type {GamesService} from "./Games.service.js";
import type {ProgressionService} from "./Progression.service.js";
import {DAILY_REWARD_MULTIPLIER, type DailyGameCode, type DailyService} from "./Daily.service.js";
import {finalTime, type StoredPuzzle} from "./PuzzleStore.js";
import {gridGame, type GridGameCode} from "./gridGames.js";
import {tracker} from "./tracker.js";
import {recordStoredLevelWin} from "./levelWin.js";
import {LevelsRepository} from "../repository/Levels.repository.js";
import {createDb} from "../db/kysely.js";
import {pool} from "../db/pool.js";

// levels : progression du mode Niveaux à utiliser (par défaut, celle créée ici)
export type GridWinDeps = { progression: ProgressionService; games: GamesService; daily: DailyService; levels?: LevelsRepository };

// Ce qui change d'un jeu à l'autre : sa mémoire des parties, ce qui est rangé dans l'historique, ses gains
export type WinRules = {
    store: { delete: (gameId: string) => void };
    gridSize: number;
    emptyCells: number;
    xp: (baseXp: number) => number;
    credits: () => number;
};

// Progression du mode Niveaux (créée au premier niveau réussi)
let levelsRepository: LevelsRepository | null = null;
const levels = () => (levelsRepository ??= new LevelsRepository(createDb(pool)));

/*
 * Fin d'une partie gagnée, pour tous les jeux de grille et de mots (la grille vient d'être reconnue juste) :
 * la partie est retirée (pas de double validation), le temps est mesuré par le serveur, et le joueur connecté
 * reçoit son XP et ses crédits. Défi du jour : seule la première réussite compte, avec des gains doublés.
 * Mode Niveaux : la réussite du niveau est enregistrée, et seule la première rapporte de l'XP et des crédits.
 * Renvoie les données de la réponse (gains, défi du jour).
 */
export async function winResult(code: DailyGameCode, gameId: string, game: StoredPuzzle<unknown>, userId: string | undefined, deps: GridWinDeps, rules: WinRules) {
    const {gridSize, emptyCells} = rules;
    rules.store.delete(gameId);
    const durationMs = finalTime(game);
    tracker.finished(gameId, durationMs, userId);
    if (!userId) return {xp: undefined, durationMs};

    if (game.level || game.season) {
        return recordStoredLevelWin(deps.levels ?? levels(), deps.progression, code, game, userId, durationMs, async () => {
            const baseXp = await deps.games.getBaseXp(code) ?? 0;
            return {xp: rules.xp(baseXp), credits: rules.credits(), gridSize, emptyCells};
        });
    }

    const daily = game.daily ? await deps.daily.recordResult(code, game.daily, userId, durationMs) : undefined;
    if (daily && !daily.counted) return {xp: undefined, durationMs, daily};

    const multiplier = daily?.counted ? DAILY_REWARD_MULTIPLIER : 1;
    const baseXp = await deps.games.getBaseXp(code) ?? 0;
    const {personalBest, xp, credits, streak} = await deps.progression.recordWin(
        userId, code, rules.xp(baseXp) * multiplier, {gridSize, emptyCells, durationMs}, rules.credits() * multiplier,
    );
    return {xp, credits, rewardMultiplier: multiplier, durationMs, personalBest, streak, daily};
}

// Jeux de gridGames.ts (ajoutés depuis 3.3) : leurs règles de gains y sont déjà
export function gridWinResult(code: GridGameCode, gameId: string, game: StoredPuzzle<unknown>, userId: string | undefined, deps: GridWinDeps) {
    const def = gridGame(code);
    return winResult(code, gameId, game, userId, deps, {
        store: def.store, gridSize: def.gridSize(game.puzzle), emptyCells: game.cluesCount,
        xp: baseXp => def.xp(baseXp, game.puzzle, game.cluesCount), credits: () => def.credits(game.puzzle, game.cluesCount),
    });
}

// Même chose, avec la réponse au joueur
export async function finishGridWin(
    res: Response<unknown, AuthLocals>, code: GridGameCode, gameId: string, game: StoredPuzzle<unknown>, deps: GridWinDeps,
) {
    res.status(200).json({status: "ok", data: await gridWinResult(code, gameId, game, res.locals.userId, deps)});
}

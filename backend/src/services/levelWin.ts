import type {LevelsRepository} from "../repository/Levels.repository.js";
import {SeasonLevelsRepository} from "../repository/SeasonLevels.repository.js";
import type {ProgressionService} from "./Progression.service.js";
import type {SeasonLevelRef} from "./PuzzleStore.js";
import {levelGame} from "../utils/levels.js";
import {BOSS_CHEST_CREDITS, BOSS_XP_MULTIPLIER, seasonSlot} from "../utils/seasonLevels.js";
import {createDb} from "../db/kysely.js";
import {pool} from "../db/pool.js";

export type LevelReward = { xp: number; credits: number; gridSize: number; emptyCells: number };

/*
 * Partie d'un niveau (mode Niveaux) réussie par un joueur connecté : la réussite du niveau est enregistrée, et l'XP et
 * les crédits ne sont donnés qu'à la première réussite. Renvoie les données de la réponse de validation, avec
 * `level: { level, first, tutorialDone }` (tutorialDone : ce niveau termine le tutoriel, première fois).
 * `reward` calcule l'XP et les crédits du jeu (appelé seulement à la première réussite).
 */
export async function recordLevelWin(
    levels: LevelsRepository,
    progression: ProgressionService,
    gameCode: string,
    levelNumber: number,
    userId: string,
    durationMs: number,
    reward: () => Promise<LevelReward>,
) {
    const {first} = await levels.complete(userId, gameCode, levelNumber, durationMs);
    const level = {level: levelNumber, first, tutorialDone: first && levelNumber === levelGame(gameCode)?.tutorial};
    if (!first) return {xp: undefined, durationMs, level};
    const {xp, credits, gridSize, emptyCells} = await reward();
    const win = await progression.recordWin(userId, gameCode, xp, {gridSize, emptyCells, durationMs}, credits);
    return {xp: win.xp, credits: win.credits, rewardMultiplier: 1, durationMs, personalBest: win.personalBest, streak: win.streak, level};
}

// Progression des niveaux de saison (créée au premier niveau de saison réussi)
let seasonLevelsRepository: SeasonLevelsRepository | null = null;
const seasonLevels = () => (seasonLevelsRepository ??= new SeasonLevelsRepository(createDb(pool)));

/*
 * Niveau de saison réussi (voir utils/seasonLevels.ts) : comme un niveau du mode Niveaux (XP et crédits à la première
 * réussite), et un boss battu la première fois rapporte double, plus le coffre. Réponse avec
 * `season: { slot, world, boss, first, chest }` (chest : crédits du coffre, 0 sinon).
 */
export async function recordSeasonLevelWin(
    progression: ProgressionService,
    gameCode: string,
    ref: SeasonLevelRef,
    userId: string,
    durationMs: number,
    reward: () => Promise<LevelReward>,
) {
    const slot = seasonSlot(ref.id, ref.slot);
    const {first} = await seasonLevels().complete(userId, ref.id, ref.slot, durationMs);
    const boss = slot?.boss ?? false;
    const chest = first && boss ? BOSS_CHEST_CREDITS : 0;
    const season = {slot: ref.slot, world: slot?.world ?? 1, boss, first, chest};
    if (!first) return {xp: undefined, durationMs, season};
    const {xp, credits, gridSize, emptyCells} = await reward();
    const multiplier = boss ? BOSS_XP_MULTIPLIER : 1;
    const win = await progression.recordWin(userId, gameCode, xp * multiplier, {gridSize, emptyCells, durationMs}, credits * multiplier + chest);
    return {xp: win.xp, credits: win.credits, rewardMultiplier: multiplier, durationMs, personalBest: win.personalBest, streak: win.streak, season};
}

// Partie d'un niveau du mode Niveaux ou d'un niveau de saison (selon la partie gardée en mémoire)
export function recordStoredLevelWin(
    levels: LevelsRepository,
    progression: ProgressionService,
    gameCode: string,
    game: { level?: number; season?: SeasonLevelRef },
    userId: string,
    durationMs: number,
    reward: () => Promise<LevelReward>,
) {
    return game.season
        ? recordSeasonLevelWin(progression, gameCode, game.season, userId, durationMs, reward)
        : recordLevelWin(levels, progression, gameCode, game.level!, userId, durationMs, reward);
}

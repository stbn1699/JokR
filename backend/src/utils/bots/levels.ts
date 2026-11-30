/*
 * Robots de l'onglet Multijoueur : 5 niveaux, du Débutant (joue presque au hasard) à l'Expert (joue au mieux).
 * Chaque jeu a son robot (utils/bots/<jeu>.ts) ; le niveau règle à la fois la profondeur de réflexion
 * et la part de coups joués au hasard (`blunder`).
 */

export const BOT_LEVELS = ["Débutant", "Facile", "Moyen", "Difficile", "Expert"] as const;
export const BOT_LEVEL_MIN = 1;
export const BOT_LEVEL_MAX = BOT_LEVELS.length;

export const isBotLevel = (v: unknown): v is number =>
    typeof v === "number" && Number.isInteger(v) && v >= BOT_LEVEL_MIN && v <= BOT_LEVEL_MAX;

export const botLevelName = (level: number) => BOT_LEVELS[level - 1] ?? "";

// Tirage entier dans [0, max[
export type Random = (max: number) => number;

// Part de coups joués au hasard selon le niveau
const BLUNDER = [0.75, 0.45, 0.2, 0.07, 0];

export const blunder = (level: number, random: Random) => random(1000) < BLUNDER[level - 1]! * 1000;

export const pick = <T>(items: T[], random: Random): T => items[random(items.length)]!;

// Noms des robots (le premier libre dans le salon)
export const BOT_NAMES = ["Bip", "Pixel", "Boulon", "Turbo", "Volt", "Circuit", "Rouage", "Zorg", "Néon", "Gizmo", "Ohm"];

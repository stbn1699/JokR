import {levelName} from "./worlds.ts";
import type {LevelInfo} from "./LevelVictory.tsx";

/*
 * Une partie de niveau est soit un niveau du mode Niveaux (/niveaux/:jeu/:niveau), soit un niveau de saison
 * (/saison/niveaux/:slot, voir backend/src/utils/seasonLevels.ts) : `info.season` le dit. Ces petites fonctions donnent,
 * pour l'un ou l'autre, la sauvegarde de la partie en cours, le nom du niveau et la carte d'où il vient.
 */

export const SEASON_LEVELS_PATH = "/saison/niveaux";

// Clé de la partie en cours gardée dans le navigateur
export function levelSaveKey(code: string, level: number, info: LevelInfo | undefined): string {
    return info?.season ? `${code}:season:${info.season.id}:${info.season.slot}` : `${code}:level:${level}`;
}

// « Monde 2 - Niveau 7 », ou pour un niveau de saison « Saison · Monde 3 - Boss »
export function levelLabel(level: number, info: LevelInfo | undefined): string {
    const season = info?.season;
    if (!season) return levelName(level);
    return `Saison · Monde ${season.world} - ${season.boss ? "Boss" : `Niveau ${season.index}`}`;
}

// Carte d'où vient le niveau, et son nom dans le fil d'Ariane
export const levelMapPath = (code: string, info: LevelInfo | undefined) => info?.season ? SEASON_LEVELS_PATH : `/niveaux/${code}`;
export const levelMapName = (info: LevelInfo | undefined) => info?.season ? "Niveaux de saison" : "Niveaux";

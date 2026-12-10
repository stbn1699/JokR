/*
 * Saisons (voir docs/plan-saisons.md) : trois mois chacune, calées sur les saisons météo (Hiver : décembre à février).
 * Pendant une saison, toute l'XP gagnée fait aussi monter le niveau de saison : 500 XP par niveau, jusqu'au 100.
 * Il repart à 1 à la saison suivante (une ligne par joueur et par saison dans season_progress).
 * Le niveau de saison donne le numéro et la couleur de la pastille sous l'icône de profil : une teinte tous les
 * 10 niveaux, aux couleurs de la saison, et une teinte spéciale au niveau 100.
 * Le niveau du compte (jamais remis à zéro) donne, lui, le contour de l'icône (voir leveling.ts).
 *
 * Commun au serveur et au site. Les jours changent à minuit, heure de Paris (dailyDate).
 */

export const SEASON_LEVEL_XP = 500;
export const SEASON_MAX_LEVEL = 100;

// Couleur de la pastille et de son numéro
export type SeasonShade = { bg: string; ink: string };

export type Season = {
    // identifiant enregistré en base (season_progress.season_id)
    id: string;
    name: string;
    // premier et dernier jour (compris), AAAA-MM-JJ
    start: string;
    end: string;
    // une teinte par dizaine de niveaux : niveaux 1-9, 10-19, …, 90-99
    shades: SeasonShade[];
    // teinte du niveau 100
    top: SeasonShade;
};

export const SEASONS: Season[] = [
    {
        id: "hiver-2026", name: "Hiver", start: "2026-12-01", end: "2027-02-28",
        // du bleu nuit au blanc de neige
        shades: [
            {bg: "#16204a", ink: "#e0e7ff"},
            {bg: "#1e3a8a", ink: "#e0e7ff"},
            {bg: "#1d4ed8", ink: "#eff6ff"},
            {bg: "#2563eb", ink: "#eff6ff"},
            {bg: "#3b82f6", ink: "#eff6ff"},
            {bg: "#60a5fa", ink: "#0b1e4a"},
            {bg: "#93c5fd", ink: "#0b1e4a"},
            {bg: "#bfdbfe", ink: "#0b1e4a"},
            {bg: "#dbeafe", ink: "#0b1e4a"},
            {bg: "#f0f7ff", ink: "#0b1e4a"},
        ],
        top: {bg: "#ffffff", ink: "#0b1e4a"},
    },
];

// Saison en cours à une date AAAA-MM-JJ (undefined : entre deux saisons, ou aucune prévue)
export function seasonAt(date: string): Season | undefined {
    return SEASONS.find(s => s.start <= date && date <= s.end);
}

export function seasonById(id: string): Season | undefined {
    return SEASONS.find(s => s.id === id);
}

// Niveau de saison pour une XP de saison (1 à 100)
export function seasonLevel(xp: number): number {
    return Math.min(SEASON_MAX_LEVEL, 1 + Math.floor(Math.max(0, xp) / SEASON_LEVEL_XP));
}

// XP dans le niveau de saison en cours (sur SEASON_LEVEL_XP ; au niveau 100, la barre reste pleine)
export function seasonXpInLevel(xp: number): number {
    return seasonLevel(xp) >= SEASON_MAX_LEVEL ? SEASON_LEVEL_XP : Math.max(0, xp) % SEASON_LEVEL_XP;
}

// Teinte de la pastille pour un niveau de saison
export function seasonShade(season: Season, level: number): SeasonShade {
    if (level >= SEASON_MAX_LEVEL) return season.top;
    return season.shades[Math.min(season.shades.length - 1, Math.floor(Math.max(1, level) / 10))]!;
}

/*
 * Saisons (voir docs/plan-saisons.md) : trois mois chacune, calées sur les saisons météo (Hiver : décembre à février).
 * Pendant une saison, toute l'XP gagnée fait aussi monter le niveau de saison : 500 XP par niveau, jusqu'au 100.
 * Il repart à 1 à la saison suivante (une ligne par joueur et par saison dans season_progress).
 * Le niveau de saison donne le numéro et la couleur de la pastille sous l'icône de profil : une teinte tous les
 * 10 niveaux, aux couleurs de la saison, et une teinte spéciale au niveau 100.
 * Le niveau du compte (jamais remis à zéro) donne, lui, le contour de l'icône (voir leveling.ts).
 *
 * Passe de saison : chaque niveau atteint donne une récompense, remise tout de suite (voir seasonReward) :
 * un objet de la saison tous les 10 niveaux (10 par saison, à gagner, pas à acheter), un tour de roue en plus
 * aux niveaux 5, 15 … 95, 25 crédits aux autres, et 1 000 crédits en plus au niveau 100.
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
    // objets du passe, des niveaux 10, 20 … 100 (identifiants de SEASON_ITEMS)
    items: string[];
};

// Sortes d'objets qu'un passe peut donner (mêmes sortes que la boutique, voir shop.ts)
export type SeasonItemKind = "background" | "pattern" | "pattern-color" | "victory-effect" | "dice-skin" | "plinko-ball" | "chip-set";

// Objets des passes : ils se gagnent, ils ne s'achètent pas
export const SEASON_ITEMS = {
    "gradient-hiver-nuit": {kind: "background", name: "Nuit d'hiver"},
    "pattern-flocons": {kind: "pattern", name: "Motif Flocons"},
    "anim-hiver-givre": {kind: "background", name: "Givre"},
    "victory-hiver": {kind: "victory-effect", name: "Bourrasque de neige"},
    "dice-hiver": {kind: "dice-skin", name: "Dés givrés"},
    "anim-hiver-neige": {kind: "background", name: "Chute de neige"},
    "color-glacier": {kind: "pattern-color", name: "Couleur Glacier"},
    "ball:hiver/1_snowball": {kind: "plinko-ball", name: "Bille Boule de neige"},
    "chips:hiver": {kind: "chip-set", name: "Jetons Cristal"},
    "anim-hiver-aurore": {kind: "background", name: "Aurore boréale"},
} as const satisfies Record<string, { kind: SeasonItemKind; name: string }>;

export type SeasonItemId = keyof typeof SEASON_ITEMS;

export const isSeasonItem = (id: unknown): id is SeasonItemId => typeof id === "string" && Object.hasOwn(SEASON_ITEMS, id);

// Crédits donnés à la place d'un objet du passe déjà possédé
export const SEASON_ITEM_FALLBACK = 150;

// Récompense d'un niveau du passe : crédits, tours de roue en plus, tickets de la loterie de la semaine, XP du
// compte (seulement le compte : elle ne fait pas monter le passe), objet de la saison
export type SeasonReward = { credits?: number; spins?: number; tickets?: number; xp?: number; item?: SeasonItemId };

// Rareté d'un niveau du passe (couleur de sa case), comme dans un passe de combat
export type SeasonRarity = "common" | "rare" | "epic" | "legendary" | "mythic";

// Crédits en plus de l'objet final, au niveau 100
export const SEASON_FINAL_CREDITS = 2000;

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
        items: [
            "gradient-hiver-nuit", "pattern-flocons", "anim-hiver-givre", "victory-hiver", "dice-hiver",
            "anim-hiver-neige", "color-glacier", "ball:hiver/1_snowball", "chips:hiver", "anim-hiver-aurore",
        ],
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

// Saisons terminées au jour `date` (leur dernier jour est passé)
export const endedSeasons = (date: string): Season[] => SEASONS.filter(s => s.end < date);

// Niveaux atteints dont la récompense attend d'être récupérée (2 à level, sauf ceux déjà récupérés)
export function pendingLevels(level: number, claimed: readonly number[]): number[] {
    const done = new Set(claimed);
    return Array.from({length: Math.max(0, Math.min(level, SEASON_MAX_LEVEL) - 1)}, (_, i) => i + 2).filter(l => !done.has(l));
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

// Saison qui donne un objet de passe (undefined : pas un objet de passe)
export function seasonOfItem(id: string): Season | undefined {
    return SEASONS.find(s => s.items.includes(id));
}

/*
 * Ce que donne le niveau `level` du passe (2 à 100 ; le niveau 1 est celui de départ). Les récompenses grossissent
 * à chaque dizaine (t = 0 pour les niveaux 2 à 9, 9 pour les niveaux 91 à 99) :
 *   x1, x2, x6, x7 : crédits, 15 × (t + 1)         x3, x8 : XP du compte, 40 + 20 t
 *   x4 : tickets de loterie, 1 + t / 3             x5 : tours de roue, 1 + t / 4
 *   x9 : coffre de crédits, 40 × (t + 1)           x0 : l'objet de la saison (+ 2 000 crédits au niveau 100)
 * Sur toute la saison : ~7 500 crédits, 2 600 XP, 22 tickets, 18 tours de roue et les 10 objets.
 */
export function seasonReward(season: Season, level: number): SeasonReward | undefined {
    if (!Number.isInteger(level) || level < 2 || level > SEASON_MAX_LEVEL) return undefined;
    const t = Math.floor((level - 1) / 10);
    switch (level % 10) {
        case 0: {
            const item = season.items[level / 10 - 1] as SeasonItemId | undefined;
            return {...item ? {item} : {credits: 100 * (t + 1)}, ...level === SEASON_MAX_LEVEL ? {credits: SEASON_FINAL_CREDITS} : {}};
        }
        case 3:
        case 8:
            return {xp: 40 + 20 * t};
        case 4:
            return {tickets: 1 + Math.floor(t / 3)};
        case 5:
            return {spins: 1 + Math.floor(t / 4)};
        case 9:
            return {credits: 40 * (t + 1)};
        default:
            return {credits: 15 * (t + 1)};
    }
}

/*
 * Rareté d'un niveau : les objets montent de rare (niveaux 10 à 30) à épique (40 à 60), légendaire (70 à 90) et
 * mythique (100) ; les autres récompenses suivent leur dizaine (commune jusqu'au niveau 39, puis rare, puis épique
 * à partir du 70), le coffre en x9 un cran au-dessus.
 */
export function seasonRarity(level: number): SeasonRarity {
    const order: SeasonRarity[] = ["common", "rare", "epic", "legendary", "mythic"];
    if (level >= SEASON_MAX_LEVEL) return "mythic";
    if (level % 10 === 0) return level <= 30 ? "rare" : level <= 60 ? "epic" : "legendary";
    const base = level < 40 ? 0 : level < 70 ? 1 : 2;
    return order[base + (level % 10 === 9 ? 1 : 0)]!;
}

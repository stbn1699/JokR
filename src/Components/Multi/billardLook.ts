/*
 * Couleurs du billard : la table, la queue et les billes (dessinées par billardDraw.ts et billardBalls.ts).
 */

// trois teintes d'un dégradé en travers (bord clair, milieu, bord sombre)
export type Shades = [string, string, string];

export const TABLE_LOOK = {
    // cadre (clair, moyen, sombre) et son liseré, bandes, tapis (centre, bord), mouches, cuir des poches, lignes tracées
    wood: ["#b4642f", "#81401d", "#4a200d"] as Shades, woodLine: "rgba(255, 220, 170, 0.3)",
    cushion: "#14693a", felt: ["#2a9f5f", "#1a7e47"] as [string, string],
    diamond: "#f3e7c9", pocket: "#2a1a0e", mark: "rgba(255, 255, 255, 0.3)",
    // laiton des plaques autour des poches (clair, moyen, sombre)
    plate: ["#f6e6bd", "#bd9450", "#5e431c"] as Shades,
};

export const CUE_LOOK = {
    // de la pointe au talon : procédé, virole, flèche, bague, talon, anneaux (et leur place), embout
    tip: ["#3b82f6", "#1d4ed8", "#1e3a8a"] as Shades, ferrule: ["#f5f5f4", "#fafaf9", "#a8a29e"] as Shades,
    shaft: ["#c8a165", "#f2d9a6", "#9c7440"] as Shades, joint: ["#1c1917", "#57534e", "#0c0a09"] as Shades,
    butt: ["#4a1d0c", "#8b3a17", "#2c0f05"] as Shades, inlay: ["#a16207", "#fde68a", "#713f12"] as Shades,
    inlays: [84, 96, 108], cap: ["#0c0a09", "#44403c", "#0c0a09"] as Shades,
};

export const BALL_WHITE = "#f6f6f0";
export const BALL_NUMBER = "#111827";
// les deux points de la blanche, pour la voir tourner
export const CUE_BALL_DOT = "#c81e28";
const BLACK = "#111827", RED = "#e8262d", YELLOW = "#ffd01c";
// les couleurs officielles du billard américain : 1 à 7 pleines, 9 à 15 les mêmes en rayées
const POOL = ["#f7c21a", "#1f55c4", "#df2329", "#6a2f9c", "#f47b20", "#0b7a4a", "#8a1f2d"];

/**
 * Couleur de la bille `b`. Jeux où l'ordre compte (`numbered`) : les vraies billes de billard ; sinon, deux groupes
 * unis, rouges (1 à 7) et jaunes (9 à 15).
 */
export function ballColor(b: number, numbered: boolean): string {
    if (b === 0) return BALL_WHITE;
    if (b === 8) return BLACK;
    if (numbered) return POOL[(b - 1) % 8]!;
    return b < 8 ? RED : YELLOW;
}

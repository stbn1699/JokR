import type {QuatreState} from "../../../backend/src/utils/quatreEnLigne.ts";

/**
 * Ce qui bouge sur la grille du quatre en ligne entre deux états, et le temps que ça prend (le dessin est dans
 * Quatre.tsx, les sons dans soundKits.ts : ils partagent ces durées pour tomber ensemble).
 */
export type QuatreMotion =
    // un jeton tombe de `rows` rangées jusqu'à la case `cell` ; `scored` : points marqués (récolte)
    | { kind: "drop"; cell: number; rows: number; scored: number }
    // le jeton du bas de la colonne sort par le dessous, les autres descendent
    | { kind: "eject"; col: number; seat: 0 | 1 }
    // nouvelle partie : la grille s'ouvre et tout tombe
    | { kind: "release"; cells: QuatreState["cells"] };

// chute libre : le temps suit la racine de la hauteur
export const fallMs = (rows: number) => Math.round(170 * Math.sqrt(rows));
// part de l'animation passée à tomber ; le reste, ce sont les rebonds (voir @keyframes quatre-drop)
export const FALL_SHARE = 0.6;
export const dropMs = (rows: number) => Math.round(fallMs(rows) / FALL_SHARE);
export const EJECT_MS = 380;

export function quatreMotion(prev: QuatreState, next: QuatreState): QuatreMotion | null {
    if (prev.cols !== next.cols || prev.rows !== next.rows) return null;
    if (next.moves < prev.moves) return {kind: "release", cells: prev.cells};
    // un coup manqué (onglet resté caché, connexion coupée) : on montre la grille telle qu'elle est, sans rejouer
    if (next.moves !== prev.moves + 1) return null;
    if (next.last !== null) {
        const scored = next.points[prev.turn] - prev.points[prev.turn];
        return {kind: "drop", cell: next.last, rows: Math.floor(next.last / next.cols) + 1, scored};
    }
    const moved = next.cells.findIndex((c, i) => c !== prev.cells[i]);
    return moved < 0 ? null : {kind: "eject", col: moved % next.cols, seat: prev.turn};
}

/** Moment (ms) où le mouvement est posé : le jeton touche le fond, la colonne est descendue. */
export const landingMs = (m: QuatreMotion | null) => m === null || m.kind === "release" ? 0 : m.kind === "drop" ? fallMs(m.rows) : EJECT_MS;

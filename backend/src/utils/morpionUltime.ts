import {defaultSettings, type SettingsOf} from "./gameSettings.js";

/*
 * Morpion ultime (onglet Multijoueur) : 9 petits morpions rangés en grand morpion, deux joueurs.
 * - La place 0 joue les croix, la place 1 les ronds ; qui commence change à chaque partie (comme le morpion).
 * - La case jouée dans une petite grille envoie l'adversaire dans la petite grille à la même position.
 *   Si cette grille est déjà gagnée ou pleine, il joue où il veut.
 * - Gagner une petite grille la marque à son signe ; aligner trois petites grilles gagne la partie.
 *   Toutes les petites grilles finies sans alignement : match nul, ou au plus de petites grilles (réglage `tie`).
 * - Variante « Conquête » : pas d'alignement, le plus de petites grilles gagnées l'emporte (la partie s'arrête dès que
 *   l'autre ne peut plus revenir).
 * Fonctions pures : le salon (services/rooms.ts) garde la partie et appelle `ultimePlay`.
 */

export type UltimeMark = 0 | 1 | null;

export type UltimeState = {
    // 81 cases : petite grille g (0 à 8), case c (0 à 8) → g * 9 + c
    cells: UltimeMark[];
    // gagnant de chaque petite grille, "draw" si elle est pleine sans gagnant
    boards: (0 | 1 | "draw" | null)[];
    turn: 0 | 1;
    // petite grille imposée au joueur suivant, null : au choix
    forced: number | null;
    winner: 0 | 1 | null;
    // petites grilles de l'alignement gagnant
    line: number[] | null;
    draw: boolean;
    // dernier coup (case 0 à 80), pour le montrer
    last: number | null;
    variant: SettingsOf<"ultime">["variant"];
    // sans alignement, le plus de petites grilles l'emporte
    byGrids: boolean;
};

const LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
];

const lineOf = <T>(cells: T[], mark: T) => LINES.find(l => l.every(i => cells[i] === mark)) ?? null;

export function ultimeStart(round: number, settings: Pick<SettingsOf<"ultime">, "variant" | "tie"> = defaultSettings("ultime")): UltimeState {
    return {
        cells: Array<UltimeMark>(81).fill(null), boards: Array(9).fill(null), turn: round % 2 === 0 ? 0 : 1,
        forced: null, winner: null, line: null, draw: false, last: null,
        variant: settings.variant, byGrids: settings.variant === "conquete" || settings.tie === "grilles",
    };
}

export const ultimeOver = (s: UltimeState) => s.winner !== null || s.draw;

// Petites grilles où l'on peut jouer maintenant
export function ultimePlayable(s: UltimeState): number[] {
    if (ultimeOver(s)) return [];
    if (s.forced !== null) return [s.forced];
    return s.boards.flatMap((b, i) => b === null ? [i] : []);
}

// Coup de la place `seat` sur la case `move` (0 à 80) ; null si le coup est refusé
export function ultimePlay(s: UltimeState, seat: number, move: unknown): UltimeState | null {
    if (ultimeOver(s) || seat !== s.turn) return null;
    if (typeof move !== "number" || !Number.isInteger(move) || move < 0 || move > 80 || s.cells[move] !== null) return null;
    const board = Math.floor(move / 9);
    if (!ultimePlayable(s).includes(board)) return null;

    const cells = [...s.cells];
    cells[move] = s.turn;
    const boards = [...s.boards];
    const small = cells.slice(board * 9, board * 9 + 9);
    if (lineOf(small, s.turn)) boards[board] = s.turn;
    else if (small.every(c => c !== null)) boards[board] = "draw";

    const line = s.variant === "conquete" ? null : lineOf(boards, s.turn);
    const target = move % 9;
    // sans alignement : aux petites grilles, quand elles sont toutes finies (ou la conquête déjà décidée)
    const count = (mark: UltimeMark) => boards.filter(b => b === mark).length;
    const open = count(null), lead = count(0) - count(1);
    const done = open === 0 || (s.variant === "conquete" && Math.abs(lead) > open);
    const byGrids = done && s.byGrids && lead !== 0 ? (lead > 0 ? 0 : 1) : null;
    return {
        ...s, cells, boards,
        turn: s.turn === 0 ? 1 : 0,
        forced: boards[target] === null ? target : null,
        winner: line ? s.turn : byGrids,
        line,
        draw: !line && done && byGrids === null,
        last: move,
    };
}

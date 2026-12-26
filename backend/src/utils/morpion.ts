import {alignedRun} from "./alignment.js";
import {defaultSettings, type SettingsOf} from "./gameSettings.js";

/*
 * Morpion (onglet Multijoueur), deux joueurs. La place 0 joue les croix (X), la place 1 les ronds (O).
 * Qui commence change à chaque manche (manche paire : X, manche impaire : O).
 * Réglages (gameSettings.ts) :
 * - grille de 3 × 3 (3 à aligner), 4 × 4 (4), 5 × 5 (4) ou 9 × 9 (5) ;
 * - éphémère : chacun a au plus autant de signes que l'alignement en demande ; en poser un de plus efface son plus
 *   ancien (on ne peut pas rejouer dans la case qui va se libérer). Match nul après MAX_EPHEMERAL coups ;
 * - à l'envers : celui qui aligne ses signes perd.
 * Fonctions pures, sans état : le salon (services/rooms.ts) garde la partie et appelle `play`.
 */

export type MorpionCell = 0 | 1 | null;

export type MorpionState = {
    board: MorpionCell[];
    // place dont c'est le tour
    turn: 0 | 1;
    // place gagnante, null tant que la partie n'est pas décidée
    winner: 0 | 1 | null;
    // cases de l'alignement
    line: number[] | null;
    draw: boolean;
    // côté de la grille, signes à aligner, variante
    size: number;
    align: number;
    variant: SettingsOf<"morpion">["variant"];
    // cases jouées encore sur la grille, de la plus ancienne à la plus récente, et nombre de coups joués
    order: number[];
    moves: number;
};

const ALIGN: Record<SettingsOf<"morpion">["grid"], number> = {"3": 3, "4": 4, "5": 4, "9": 5};
export const MAX_EPHEMERAL = 100;

export function morpionStart(round: number, settings: Pick<SettingsOf<"morpion">, "variant" | "grid"> = defaultSettings("morpion")): MorpionState {
    const size = Number(settings.grid);
    return {
        board: Array<MorpionCell>(size * size).fill(null), turn: round % 2 === 0 ? 0 : 1, winner: null, line: null, draw: false,
        size, align: ALIGN[settings.grid], variant: settings.variant, order: [], moves: 0,
    };
}

export const morpionOver = (s: MorpionState) => s.winner !== null || s.draw;

// Éphémère : la case que le prochain coup de `seat` effacera (null : aucune)
export function morpionFading(s: MorpionState, seat: 0 | 1 = s.turn): number | null {
    if (s.variant !== "ephemere" || morpionOver(s)) return null;
    const mine = s.order.filter(i => s.board[i] === seat);
    return mine.length >= s.align ? mine[0]! : null;
}

// Coup de la place `seat` sur la case `move` ; null si le coup est refusé
export function morpionPlay(s: MorpionState, seat: number, move: unknown): MorpionState | null {
    if (morpionOver(s) || seat !== s.turn) return null;
    if (typeof move !== "number" || !Number.isInteger(move) || move < 0 || move >= s.board.length || s.board[move] !== null) return null;
    const board = [...s.board];
    const fading = morpionFading(s);
    if (fading !== null) board[fading] = null;
    board[move] = s.turn;
    const other = s.turn === 0 ? 1 : 0;
    const line = alignedRun(board, s.size, s.size, move, s.align);
    const moves = s.moves + 1;
    return {
        ...s, board, turn: other, line, moves,
        order: [...s.order.filter(i => i !== fading), move],
        winner: line ? (s.variant === "envers" ? other : s.turn) : null,
        draw: !line && (board.every(c => c !== null) || (s.variant === "ephemere" && moves >= MAX_EPHEMERAL)),
    };
}

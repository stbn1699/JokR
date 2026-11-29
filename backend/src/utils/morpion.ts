/*
 * Morpion (onglet Multijoueur) : grille de 3 × 3, deux joueurs. La place 0 joue les croix (X), la place 1 les ronds (O).
 * Qui commence change à chaque manche (manche paire : X, manche impaire : O).
 * Fonctions pures, sans état : le salon (services/rooms.ts) garde la partie et appelle `play`.
 */

export type MorpionCell = 0 | 1 | null;

export type MorpionState = {
    board: MorpionCell[];
    // place dont c'est le tour
    turn: 0 | 1;
    // place gagnante, null tant que personne n'a aligné trois signes
    winner: 0 | 1 | null;
    // cases de la ligne gagnante
    line: number[] | null;
    draw: boolean;
};

const LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
];

export function morpionStart(round: number): MorpionState {
    return {board: Array<MorpionCell>(9).fill(null), turn: round % 2 === 0 ? 0 : 1, winner: null, line: null, draw: false};
}

export const morpionOver = (s: MorpionState) => s.winner !== null || s.draw;

// Coup de la place `seat` sur la case `move` (0 à 8) ; null si le coup est refusé
export function morpionPlay(s: MorpionState, seat: number, move: unknown): MorpionState | null {
    if (morpionOver(s) || seat !== s.turn) return null;
    if (typeof move !== "number" || !Number.isInteger(move) || move < 0 || move > 8 || s.board[move] !== null) return null;
    const board = [...s.board];
    board[move] = s.turn;
    const line = LINES.find(l => l.every(i => board[i] === s.turn)) ?? null;
    return {
        board,
        turn: s.turn === 0 ? 1 : 0,
        winner: line ? s.turn : null,
        line,
        draw: !line && board.every(c => c !== null),
    };
}

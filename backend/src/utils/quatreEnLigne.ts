/*
 * Quatre en ligne (onglet Multijoueur) : grille verticale de 7 colonnes sur 6 rangées, deux joueurs.
 * - La place 0 joue les jetons jaunes, la place 1 les rouges ; qui commence change à chaque partie.
 * - On choisit une colonne, le jeton tombe tout en bas ; aligner 4 jetons (ligne, colonne, diagonale) gagne.
 * - Grille pleine sans alignement : match nul.
 * Fonctions pures : le salon (services/rooms.ts) garde la partie et appelle `quatrePlay`.
 */

export const QUATRE_COLS = 7;
export const QUATRE_ROWS = 6;

export type QuatreState = {
    // cases rangée par rangée, du haut (rangée 0) vers le bas : rangée r, colonne c → r * 7 + c
    cells: (0 | 1 | null)[];
    turn: 0 | 1;
    winner: 0 | 1 | null;
    // cases de l'alignement gagnant (4 ou plus)
    line: number[] | null;
    draw: boolean;
    // case du dernier jeton posé
    last: number | null;
};

export function quatreStart(round: number): QuatreState {
    return {cells: Array(QUATRE_COLS * QUATRE_ROWS).fill(null), turn: round % 2 === 0 ? 0 : 1, winner: null, line: null, draw: false, last: null};
}

export const quatreOver = (s: QuatreState) => s.winner !== null || s.draw;

// Cases alignées avec `cell` (même jeton), dans les 4 directions ; la plus longue suite si elle fait 4 ou plus
function alignment(cells: QuatreState["cells"], cell: number): number[] | null {
    const mark = cells[cell];
    const row = Math.floor(cell / QUATRE_COLS), col = cell % QUATRE_COLS;
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]] as const) {
        const run = [cell];
        for (const sign of [1, -1]) {
            let r = row + dr * sign, c = col + dc * sign;
            while (r >= 0 && r < QUATRE_ROWS && c >= 0 && c < QUATRE_COLS && cells[r * QUATRE_COLS + c] === mark) {
                run.push(r * QUATRE_COLS + c);
                r += dr * sign;
                c += dc * sign;
            }
        }
        if (run.length >= 4) return run.sort((a, b) => a - b);
    }
    return null;
}

// Jeton de la place `seat` dans la colonne `move` (0 à 6) ; null si le coup est refusé (colonne pleine…)
export function quatrePlay(s: QuatreState, seat: number, move: unknown): QuatreState | null {
    if (quatreOver(s) || seat !== s.turn) return null;
    if (typeof move !== "number" || !Number.isInteger(move) || move < 0 || move >= QUATRE_COLS) return null;
    let row = QUATRE_ROWS - 1;
    while (row >= 0 && s.cells[row * QUATRE_COLS + move] !== null) row--;
    if (row < 0) return null;
    const cell = row * QUATRE_COLS + move;
    const cells = [...s.cells];
    cells[cell] = s.turn;
    const line = alignment(cells, cell);
    return {
        cells,
        turn: s.turn === 0 ? 1 : 0,
        winner: line ? s.turn : null,
        line,
        draw: !line && cells.every(c => c !== null),
        last: cell,
    };
}

import {morpionPlay, type MorpionState} from "../morpion.js";
import {ultimePlay, ultimePlayable, type UltimeState} from "../morpionUltime.js";
import {QUATRE_COLS, QUATRE_ROWS, quatrePlay, type QuatreState} from "../quatreEnLigne.js";
import {blunder, pick, type Random} from "./levels.js";
import {bestMove, type Searchable, WIN} from "./search.js";

/*
 * Robots des jeux à deux joueurs : morpion, morpion ultime, quatre en ligne.
 * Selon le niveau : un coup au hasard (de plus en plus rare), sinon le meilleur coup trouvé par la recherche,
 * de plus en plus profonde.
 */

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

// Fin de partie notée pour le joueur dont c'est le tour (il vient de perdre si quelqu'un a gagné)
const ended = (winner: number | null, turn: number, depth: number) => winner === null ? 0 : winner === turn ? WIN + depth : -WIN - depth;

// --- Morpion : recherche complète (9 cases au plus)

const morpionGame: Searchable<MorpionState> = {
    moves: s => s.board.flatMap((c, i) => c === null ? [i] : []),
    play: (s, m) => morpionPlay(s, s.turn, m)!,
    over: s => s.winner !== null || s.draw,
    score: (s, depth) => ended(s.winner, s.turn, depth),
};

const MORPION_DEPTH = [1, 2, 3, 9, 9];

export function morpionBot(s: MorpionState, level: number, random: Random): number {
    if (blunder(level, random)) return pick(morpionGame.moves(s), random);
    return bestMove(morpionGame, s, MORPION_DEPTH[level - 1]!, random);
}

// --- Morpion ultime : grilles gagnées, lignes du grand morpion, et deux-alignés dans les petites grilles

function lineScore(cells: (number | "draw" | null)[], me: number, weight: number): number {
    let total = 0;
    for (const line of LINES) {
        const marks = line.map(i => cells[i]);
        if (marks.includes("draw")) continue;
        const mine = marks.filter(c => c === me).length;
        const theirs = marks.filter(c => c !== null && c !== me).length;
        if (mine && !theirs) total += mine * mine * weight;
        else if (theirs && !mine) total -= theirs * theirs * weight;
    }
    return total;
}

const ultimeGame: Searchable<UltimeState> = {
    moves: s => ultimePlayable(s).flatMap(g => Array.from({length: 9}, (_, c) => g * 9 + c).filter(i => s.cells[i] === null)),
    play: (s, m) => ultimePlay(s, s.turn, m)!,
    over: s => s.winner !== null || s.draw,
    score: (s, depth) => {
        if (s.winner !== null || s.draw) return ended(s.winner, s.turn, depth);
        let total = lineScore(s.boards, s.turn, 20);
        s.boards.forEach((owner, g) => {
            if (owner !== null) return;
            total += lineScore(s.cells.slice(g * 9, g * 9 + 9), s.turn, g === 4 ? 2 : 1);
        });
        return total;
    },
};

const ULTIME_DEPTH = [1, 1, 2, 3, 4];

export function ultimeBot(s: UltimeState, level: number, random: Random): number {
    const moves = ultimeGame.moves(s);
    if (blunder(level, random)) return pick(moves, random);
    // jeu libre (beaucoup de coups possibles) : moins profond pour rester rapide
    const depth = Math.min(ULTIME_DEPTH[level - 1]!, moves.length > 20 ? 2 : 9);
    return bestMove(ultimeGame, s, depth, random);
}

// --- Quatre en ligne : fenêtres de 4 cases, colonne du milieu favorisée

const WINDOWS: number[][] = [];
for (let r = 0; r < QUATRE_ROWS; r++) {
    for (let c = 0; c < QUATRE_COLS; c++) {
        for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
            const cells = [0, 1, 2, 3].map(k => [r + dr! * k, c + dc! * k] as const);
            if (cells.every(([rr, cc]) => rr >= 0 && rr < QUATRE_ROWS && cc >= 0 && cc < QUATRE_COLS)) {
                WINDOWS.push(cells.map(([rr, cc]) => rr * QUATRE_COLS + cc));
            }
        }
    }
}

const WINDOW_POINTS = [0, 1, 5, 50];
// colonnes du milieu d'abord : l'élagage coupe plus tôt
const COLUMN_ORDER = [3, 2, 4, 1, 5, 0, 6];

const quatreGame: Searchable<QuatreState> = {
    moves: s => COLUMN_ORDER.filter(c => s.cells[c] === null),
    play: (s, m) => quatrePlay(s, s.turn, m)!,
    over: s => s.winner !== null || s.draw,
    score: (s, depth) => {
        if (s.winner !== null || s.draw) return ended(s.winner, s.turn, depth);
        let total = 0;
        for (const w of WINDOWS) {
            const mine = w.filter(i => s.cells[i] === s.turn).length;
            const theirs = w.filter(i => s.cells[i] !== null && s.cells[i] !== s.turn).length;
            if (mine && !theirs) total += WINDOW_POINTS[mine]!;
            else if (theirs && !mine) total -= WINDOW_POINTS[theirs]!;
        }
        for (let r = 0; r < QUATRE_ROWS; r++) {
            const center = s.cells[r * QUATRE_COLS + 3];
            if (center !== null) total += center === s.turn ? 3 : -3;
        }
        return total;
    },
};

const QUATRE_DEPTH = [1, 2, 3, 5, 6];

export function quatreBot(s: QuatreState, level: number, random: Random): number {
    if (blunder(level, random)) return pick(quatreGame.moves(s), random);
    return bestMove(quatreGame, s, QUATRE_DEPTH[level - 1]!, random);
}

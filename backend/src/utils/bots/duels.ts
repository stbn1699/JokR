import {morpionPlay, type MorpionState} from "../morpion.js";
import {ultimePlay, ultimePlayable, type UltimeState} from "../morpionUltime.js";
import {quatreMoves, quatrePlay, type QuatreState} from "../quatreEnLigne.js";
import {windowsOf} from "../alignment.js";
import {blunder, pick, type Random} from "./levels.js";
import {bestMove, type Searchable, WIN} from "./search.js";

/*
 * Robots des jeux à deux joueurs : morpion, morpion ultime, quatre en ligne.
 * Selon le niveau : un coup au hasard (de plus en plus rare), sinon le meilleur coup trouvé par la recherche,
 * de plus en plus profonde.
 * Les variantes (gameSettings.ts) passent par les règles du jeu elles-mêmes ; la note d'une position change de signe
 * « à l'envers », et compte les points de la récolte ou les petites grilles de la conquête.
 */

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

// Fin de partie notée pour le joueur dont c'est le tour (il vient de perdre si quelqu'un a gagné)
const ended = (winner: number | null, turn: number, depth: number) => winner === null ? 0 : winner === turn ? WIN + depth : -WIN - depth;

// Suites de cases encore gagnables : plus il y a de signes d'un seul joueur, plus elles comptent
const WINDOW_POINTS = [0, 1, 5, 50, 500];

function windowScore(cells: (number | null)[], windows: number[][], me: number): number {
    let total = 0;
    for (const w of windows) {
        let mine = 0, theirs = 0;
        for (const i of w) {
            const c = cells[i];
            if (c === null || c === undefined) continue;
            if (c === me) mine++;
            else theirs++;
            if (mine && theirs) break;
        }
        if (mine && !theirs) total += WINDOW_POINTS[mine] ?? 500;
        else if (theirs && !mine) total -= WINDOW_POINTS[theirs] ?? 500;
    }
    return total;
}

// --- Morpion : recherche complète en 3 × 3 (9 cases au plus), limitée sur les grandes grilles

// Cases libres ; sur la grande grille, seulement celles qui touchent un signe (au centre pour commencer)
function morpionMoves(s: MorpionState): number[] {
    const free = s.board.flatMap((c, i) => c === null ? [i] : []);
    if (s.size <= 5) return free;
    const near = free.filter(i => {
        const r = Math.floor(i / s.size), c = i % s.size;
        return s.order.some(o => Math.abs(Math.floor(o / s.size) - r) <= 1 && Math.abs(o % s.size - c) <= 1);
    });
    return near.length ? near : free.includes(Math.floor(s.board.length / 2)) ? [Math.floor(s.board.length / 2)] : free;
}

const morpionGame: Searchable<MorpionState> = {
    moves: morpionMoves,
    play: (s, m) => morpionPlay(s, s.turn, m)!,
    over: s => s.winner !== null || s.draw,
    score: (s, depth) => {
        if (s.winner !== null || s.draw) return ended(s.winner, s.turn, depth);
        const total = windowScore(s.board, windowsOf(s.size, s.size, s.align), s.turn);
        return s.variant === "envers" ? -total : total;
    },
};

// profondeur par niveau, selon la grille (l'éphémère ne finit pas forcément : pas de recherche complète)
function morpionDepth(s: MorpionState, level: number): number {
    if (s.size === 3) return (s.variant === "ephemere" ? [1, 2, 3, 5, 7] : [1, 2, 3, 9, 9])[level - 1]!;
    return (s.size === 9 ? [1, 1, 2, 2, 3] : [1, 2, 3, 3, 4])[level - 1]!;
}

export function morpionBot(s: MorpionState, level: number, random: Random): number {
    if (blunder(level, random)) return pick(morpionGame.moves(s), random);
    return bestMove(morpionGame, s, morpionDepth(s, level), random);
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
        // conquête : seul le nombre de petites grilles compte
        const lead = s.boards.filter(b => b === s.turn).length - s.boards.filter(b => b === 1 - s.turn).length;
        let total = s.variant === "conquete" ? lead * 40 : lineScore(s.boards, s.turn, 20) + (s.byGrids ? lead * 4 : 0);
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

// --- Quatre en ligne : suites encore gagnables, colonne du milieu favorisée

const quatreGame: Searchable<QuatreState> = {
    // colonnes du milieu d'abord : l'élagage coupe plus tôt
    moves: s => quatreMoves(s).sort((a, b) => Math.abs(a % s.cols - (s.cols - 1) / 2) - Math.abs(b % s.cols - (s.cols - 1) / 2)),
    play: (s, m) => quatrePlay(s, s.turn, m)!,
    over: s => s.winner !== null || s.draw,
    score: (s, depth) => {
        if (s.winner !== null || s.draw) return ended(s.winner, s.turn, depth);
        let total = windowScore(s.cells, windowsOf(s.cols, s.rows, s.align), s.turn);
        if (s.cols % 2 === 1) {
            for (let r = 0; r < s.rows; r++) {
                const center = s.cells[r * s.cols + (s.cols - 1) / 2];
                if (center !== null) total += center === s.turn ? 3 : -3;
            }
        }
        if (s.variant === "envers") return -total;
        // récolte : les points déjà marqués valent plus que les promesses
        if (s.variant === "recolte") return (s.points[s.turn] - s.points[s.turn === 0 ? 1 : 0]) * 200 + total;
        return total;
    },
};

const QUATRE_DEPTH = [1, 2, 3, 5, 6];

export function quatreBot(s: QuatreState, level: number, random: Random): number {
    const moves = quatreGame.moves(s);
    if (blunder(level, random)) return pick(moves, random);
    // plus de coups possibles (grande grille, éjection) ou élagage moins efficace (à l'envers) : moins profond pour rester rapide
    const less = (s.cols > 7 ? 1 : 0) + (s.variant === "classique" ? 0 : 1);
    return bestMove(quatreGame, s, Math.max(1, QUATRE_DEPTH[level - 1]! - (level >= 4 ? less : 0)), random);
}

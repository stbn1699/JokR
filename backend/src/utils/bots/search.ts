import {pick, type Random} from "./levels.js";

/*
 * Recherche minimax (négamax avec élagage alpha-bêta) pour les jeux à deux joueurs au tour par tour
 * (morpion, morpion ultime, quatre en ligne). `score` note une position pour le joueur dont c'est le tour
 * (`depth` : profondeur restante, pour préférer les victoires rapides et les défaites lentes).
 */

export type Searchable<S> = {
    moves: (s: S) => number[];
    play: (s: S, move: number) => S;
    score: (s: S, depth: number) => number;
    over: (s: S) => boolean;
};

export const WIN = 100_000;

function negamax<S>(g: Searchable<S>, s: S, depth: number, alpha: number, beta: number): number {
    if (depth === 0 || g.over(s)) return g.score(s, depth);
    let best = -Infinity;
    for (const m of g.moves(s)) {
        const v = -negamax(g, g.play(s, m), depth - 1, -beta, -alpha);
        if (v > best) best = v;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
    }
    return best;
}

// Meilleur coup à `depth` demi-coups (au hasard parmi les meilleurs ex æquo). Les notes sont entières : un coup est coupé
// dès qu'il est moins bon que le meilleur, les ex æquo gardent leur vraie note.
export function bestMove<S>(g: Searchable<S>, s: S, depth: number, random: Random): number {
    let best = -Infinity;
    let choices: number[] = [];
    for (const m of g.moves(s)) {
        const v = -negamax(g, g.play(s, m), depth - 1, -Infinity, -(best - 1));
        if (v > best) {
            best = v;
            choices = [m];
        } else if (v === best) choices.push(m);
    }
    return pick(choices, random);
}

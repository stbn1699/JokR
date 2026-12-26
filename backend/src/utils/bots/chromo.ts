import {chromoCard, chromoCardPoints, chromoNext, chromoPlayable, type ChromoState} from "../chromo.js";
import {blunder, pick, type Random} from "./levels.js";

/*
 * Robot de Chromo. Il ne regarde que sa main et ce que tout le monde voit (carte du dessus, couleur, nombre de cartes
 * des autres, couleurs qu'un joueur n'a pas suivies), jamais la pioche ni les autres mains.
 * - Débutant : une carte qui se pose au hasard, une couleur au hasard
 * - Facile : suit les couleurs qu'il a le plus en main, et choisit celle dont il a le plus de cartes
 * - Moyen : garde ses Caméléon pour la fin, se débarrasse d'abord des grosses cartes
 * - Difficile : attaque le joueur suivant quand il n'a plus que 1 ou 2 cartes (+2, +4, Saute, Demi-tour)
 * - Expert : vise les couleurs que le joueur suivant n'a pas pu suivre
 * Chaque niveau joue parfois au hasard (`blunder`), de moins en moins.
 */

type ChromoMove = { play: number; color?: number } | { draw: true } | { keep: true };

const isWild = (card: number) => chromoCard(card).color === null;

// le joueur qui jouera après lui (sans compter un Saute)
const nextSeat = (s: ChromoState) => chromoNext(s, s.turn);

// Couleur à annoncer avec un Caméléon
function bestColor(s: ChromoState, hand: number[], level: number, random: Random): number {
    if (level <= 1) return random(4);
    const voids = s.voids[nextSeat(s)] ?? [];
    let best = 0, bestScore = -Infinity;
    for (let c = 0; c < 4; c++) {
        let score = hand.filter(card => chromoCard(card).color === c).length * 3;
        if (level >= 5 && voids.includes(c)) score += 4;
        // à égalité, au hasard
        score += random(100) / 1000;
        if (score > bestScore) [best, bestScore] = [c, score];
    }
    return best;
}

// Intérêt de poser `card` (plus c'est haut, mieux c'est)
function cardScore(s: ChromoState, card: number, hand: number[], options: number, level: number): number {
    const {color, kind} = chromoCard(card);
    let score = 0;
    if (color !== null) score += hand.filter(c => chromoCard(c).color === color).length * 2;
    if (level >= 3) {
        // un Caméléon se garde tant qu'on a autre chose à poser
        if (color === null && options > 1 && hand.length > 2) score -= 30;
        score += chromoCardPoints(card) / 2;
    }
    const next = nextSeat(s);
    const nextCount = s.hands[next]!.length;
    if (level >= 4 && nextCount <= 2) {
        const attack = kind === "plus2" || kind === "cameleon4" || kind === "saute" || (kind === "demitour" && s.hands.length - s.out.length > 2);
        if (attack) score += 40;
    }
    // élimination : pousser un joueur suivant presque plein
    if (level >= 4 && s.limit !== null && nextCount >= s.limit - 5 && (kind === "plus2" || kind === "cameleon4")) score += 60;
    if (level >= 5 && color !== null && (s.voids[next] ?? []).includes(color)) score += 15;
    return score;
}

export function chromoBot(s: ChromoState, level: number, random: Random): ChromoMove {
    const hand = s.hands[s.turn]!;
    const playable = chromoPlayable(s);
    const withColor = (card: number): ChromoMove =>
        isWild(card) ? {play: card, color: bestColor(s, hand.filter(c => c !== card), level, random)} : {play: card};

    // il vient de piocher une carte qui se pose
    if (s.drawn !== null) {
        if (level >= 3 && isWild(s.drawn) && hand.length > 3) return {keep: true};
        return withColor(s.drawn);
    }
    if (playable.length === 0) return {draw: true};
    if (level <= 1 || blunder(level, random)) return withColor(pick(playable, random));

    let best = playable[0]!, bestScore = -Infinity;
    for (const card of playable) {
        const score = cardScore(s, card, hand, playable.length, level) + random(100) / 1000;
        if (score > bestScore) [best, bestScore] = [card, score];
    }
    return withColor(best);
}

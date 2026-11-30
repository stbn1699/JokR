import {cardValue, PRESIDENT_TWO, type PresidentState} from "../president.js";
import {pick, type Random} from "./levels.js";

/*
 * Robot du Président.
 * - Débutant : un coup possible au hasard (passer compris)
 * - Facile : la plus petite combinaison possible ; ouvre avec sa plus petite carte
 * - Moyen : évite de casser une paire ou un brelan pour suivre ; ouvre avec toutes les cartes de sa plus petite valeur
 * - Difficile : garde ses as et ses 2 tant que le pli est faible et qu'il a encore beaucoup de cartes
 * - Expert : en fin de main, reprend la main avec ses cartes fortes avant de vider le reste
 */

type Play = number[];

function groups(hand: number[]): Map<number, number[]> {
    const g = new Map<number, number[]>();
    for (const c of hand) g.set(cardValue(c), [...g.get(cardValue(c)) ?? [], c]);
    return g;
}

export function presidentBot(s: PresidentState, level: number, random: Random): unknown {
    const hand = s.hands[s.turn]!;
    const byValue = groups(hand);
    const values = [...byValue.keys()].sort((a, b) => a - b);
    const top = s.pile.at(-1);

    // Ouvrir le pli
    if (!top) {
        if (level === 1) {
            const v = pick(values, random);
            return {play: byValue.get(v)!.slice(0, 1 + random(byValue.get(v)!.length))};
        }
        if (level === 2) return {play: [hand[0]!]};
        // Expert, fin de main : un coup imbattable (un 2) d'abord, pour rouvrir ensuite avec le reste
        if (level >= 5 && values.length <= 3 && byValue.has(PRESIDENT_TWO) && values.length > 1) {
            return {play: byValue.get(PRESIDENT_TWO)!};
        }
        return {play: byValue.get(values[0]!)!};
    }

    // Suivre : même nombre de cartes, plus fortes
    const need = top.cards.length;
    const topValue = cardValue(top.cards[0]!);
    const options: Play[] = values.filter(v => v > topValue && byValue.get(v)!.length >= need).map(v => byValue.get(v)!.slice(0, need));
    if (options.length === 0) return {pass: true};

    if (level === 1) {
        const choice = random(options.length + 1);
        return choice === options.length ? {pass: true} : {play: options[choice]};
    }
    if (level === 2) return {play: options[0]};

    // sans casser de groupe si possible
    const exact = options.filter(o => byValue.get(cardValue(o[0]!))!.length === need);
    const choice = exact[0] ?? options[0]!;
    if (level >= 4) {
        const strong = cardValue(choice[0]!) >= PRESIDENT_TWO - 1;
        // pli faible, beaucoup de cartes en main : on garde les as et les 2 pour plus tard
        if (strong && topValue < 7 && hand.length > 5) return {pass: true};
    }
    return {play: choice};
}

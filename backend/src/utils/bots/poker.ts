import {type Card, newShoe} from "../blackjack.js";
import {handValue, RANK_VALUE} from "../pokerHands.js";
import {POKER_MAX_DISCARDS, pokerOptions, pokerPot, type PokerTableState} from "../pokerTable.js";
import type {Random} from "./levels.js";

/*
 * Robot du poker. Il ne regarde que ses cartes et le tableau, jamais celles des autres.
 * - Il estime ses chances de gagner en tirant au hasard les cartes qu'il ne voit pas, avec une erreur d'autant plus
 *   grande que le niveau est bas (un Débutant se trompe souvent, l'Expert presque jamais).
 * - Il suit quand ses chances valent le prix à payer, relance quand il est bien devant, et bluffe un peu à haut niveau.
 */
const DEALS = 120;
// erreur sur ses chances, de chaque côté, selon le niveau
const ERROR = [0.35, 0.22, 0.12, 0.06, 0.02];
const BLUFF = [0.02, 0.02, 0.04, 0.07, 0.09];

const same = (a: Card, b: Card) => a.rank === b.rank && a.suit === b.suit;

function chances(s: PokerTableState, seat: number, random: Random): number {
    const mine = s.players[seat]!.cards as Card[];
    const known = [...mine, ...s.board];
    const others = s.players.filter((p, i) => i !== seat && p.dealt && !p.folded).length;
    const deck = newShoe(random, 1).filter(c => !known.some(k => same(c, k)));
    // les `n` premières cartes tirées au hasard, une à une
    let dealt = 0;
    const deal = (n: number) => {
        const from = dealt;
        for (; dealt < from + n; dealt++) {
            const j = dealt + random(deck.length - dealt);
            [deck[dealt], deck[j]] = [deck[j]!, deck[dealt]!];
        }
        return deck.slice(from, dealt);
    };
    let won = 0;
    for (let i = 0; i < DEALS; i++) {
        dealt = 0;
        const board = s.variant === "holdem" ? [...s.board, ...deal(5 - s.board.length)] : [];
        const me = handValue([...mine, ...board]);
        let best = 1;
        for (let o = 0; o < others; o++) {
            const value = handValue([...deal(mine.length), ...board]);
            if (value > me) {
                best = 0;
                break;
            }
            if (value === me) best = 0.5;
        }
        won += best;
    }
    return won / DEALS;
}

// Cartes à changer : on garde ce qui va ensemble, quatre cartes d'une couleur, sinon les deux plus fortes
function discards(cards: Card[], level: number): number[] {
    const count = (c: Card) => cards.filter(d => d.rank === c.rank).length;
    const all = cards.map((_, i) => i);
    const value = handValue(cards);
    const paired = all.filter(i => count(cards[i]!) > 1);
    // quinte, couleur, full… : servi
    if (paired.length === 0 && value >= handValue([
        {rank: "A", suit: "coeur"}, {rank: "2", suit: "pique"}, {rank: "3", suit: "coeur"}, {rank: "4", suit: "coeur"}, {rank: "5", suit: "coeur"},
    ])) return [];
    if (paired.length > 0) return all.filter(i => !paired.includes(i));
    if (level >= 3) {
        const odd = all.filter(i => cards.filter(c => c.suit === cards[i]!.suit).length < 4);
        if (odd.length === 1) return odd;
    }
    return all.sort((a, b) => RANK_VALUE[cards[a]!.rank] - RANK_VALUE[cards[b]!.rank]).slice(0, POKER_MAX_DISCARDS);
}

export function pokerBot(s: PokerTableState, level: number, random: Random): unknown {
    const seat = s.turn;
    if (s.street === "draw") return {type: "draw", discard: discards(s.players[seat]!.cards as Card[], level)};

    const {toCall, minTo, maxTo, canRaise} = pokerOptions(s, seat);
    const roll = () => random(1000) / 1000;
    const error = ERROR[level - 1]!;
    const odds = chances(s, seat, random) + (roll() * 2 - 1) * error;
    const pot = pokerPot(s);
    const rivals = s.players.filter((p, i) => i !== seat && p.dealt && !p.folded).length;
    // 1 : ni devant ni derrière la moyenne de la table
    const strength = odds * (rivals + 1);
    const raise = (share: number) => ({type: "raise", to: Math.min(maxTo, Math.max(minTo, s.current + Math.round(pot * share)))});

    if (canRaise && (strength > 1.45 && roll() < 0.75 || toCall === 0 && roll() < BLUFF[level - 1]!)) return raise(0.4 + roll() * 0.5);
    if (toCall === 0) return {type: "check"};
    // une grosse mise annonce une bonne main : on demande un peu plus que le prix exact
    const price = toCall / (pot + toCall);
    return odds > price + (toCall > pot / 2 ? 0.08 : 0) ? {type: "call"} : {type: "fold"};
}

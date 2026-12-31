import type {Card, Rank} from "./blackjack.js";

/*
 * Mains de poker entre joueurs (utils/pokerTable.ts) : la meilleure combinaison de 5 cartes parmi 5 à 7, comparable
 * d'un joueur à l'autre (`value` : la plus grande gagne, égale : on partage). Les couleurs ne départagent jamais.
 * Commun au serveur et au site (nom de la main du joueur). Le vidéo poker du Hasard a ses propres règles (utils/poker.ts).
 */

export const RANK_VALUE: Record<Rank, number> = {"2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, "10": 10, J: 11, Q: 12, K: 13, A: 14};

export type BestHand = { value: number; name: string; cards: Card[] };

const HIGH = 0, PAIR = 1, TWO_PAIR = 2, TRIPS = 3, STRAIGHT = 4, FLUSH = 5, FULL = 6, QUADS = 7, STRAIGHT_FLUSH = 8;

const ONE: Record<number, string> = {11: "valet", 12: "dame", 13: "roi", 14: "as"};
const one = (v: number) => ONE[v] ?? String(v);
const many = (v: number) => v === 14 ? "as" : v > 10 ? `${one(v)}s` : String(v);
const ofMany = (v: number) => v === 14 ? "d'as" : `de ${many(v)}`;
const upTo = (v: number) => v === 14 ? "à l'as" : v === 12 ? "à la dame" : `au ${one(v)}`;

// Combinaison de 5 cartes : sa famille, et les valeurs qui départagent, de la plus importante à la moins importante
function rankFive(cards: Card[]): { cat: number; values: number[] } {
    const counts = new Map<number, number>();
    for (const c of cards) counts.set(RANK_VALUE[c.rank], (counts.get(RANK_VALUE[c.rank]) ?? 0) + 1);
    const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const values = groups.map(g => g[0]);
    const first = groups[0]![1], second = groups[1]![1];
    if (first === 4) return {cat: QUADS, values};
    if (first === 3) return {cat: second === 2 ? FULL : TRIPS, values};
    if (first === 2) return {cat: second === 2 ? TWO_PAIR : PAIR, values};
    const flush = cards.every(c => c.suit === cards[0]!.suit);
    // as-2-3-4-5 : l'as compte pour 1, la suite s'arrête au 5
    const wheel = values[0] === 14 && values[1] === 5;
    if (wheel || values[0]! - values[4]! === 4) return {cat: flush ? STRAIGHT_FLUSH : STRAIGHT, values: [wheel ? 5 : values[0]!]};
    return {cat: flush ? FLUSH : HIGH, values};
}

function nameOf(cat: number, v: number[]): string {
    switch (cat) {
        case STRAIGHT_FLUSH: return v[0] === 14 ? "Quinte flush royale" : `Quinte flush ${upTo(v[0]!)}`;
        case QUADS: return `Carré ${ofMany(v[0]!)}`;
        case FULL: return `Full : ${many(v[0]!)} et ${many(v[1]!)}`;
        case FLUSH: return `Couleur ${upTo(v[0]!)}`;
        case STRAIGHT: return `Quinte ${upTo(v[0]!)}`;
        case TRIPS: return `Brelan ${ofMany(v[0]!)}`;
        case TWO_PAIR: return `Double paire : ${many(v[0]!)} et ${many(v[1]!)}`;
        case PAIR: return `Paire ${ofMany(v[0]!)}`;
        default: return `Carte haute : ${one(v[0]!)}`;
    }
}

const score = ({cat, values}: { cat: number; values: number[] }) => {
    let n = cat;
    for (let i = 0; i < 5; i++) n = n * 15 + (values[i] ?? 0);
    return n;
};

// Toutes les façons de prendre 5 cartes
function fives(cards: Card[]): Card[][] {
    if (cards.length <= 5) return [cards];
    return cards.flatMap((_, i) => i < cards.length - 5 + 1 ? fivesFrom(cards, i) : []);
}

function fivesFrom(cards: Card[], first: number): Card[][] {
    const out: Card[][] = [];
    const n = cards.length;
    for (let b = first + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
        out.push([cards[first]!, cards[b]!, cards[c]!, cards[d]!, cards[e]!]);
    }
    return out;
}

// Plus haute carte d'une suite dans ces valeurs (une par bit), 0 : pas de suite
function straightTop(bits: number): number {
    const all = bits & (1 << 14) ? bits | 2 : bits;
    for (let top = 14; top >= 5; top--) {
        const run = 0b11111 << (top - 4);
        if ((all & run) === run) return top;
    }
    return 0;
}

// Valeur seule de la meilleure main (la même que `bestHand`), sans essayer toutes les combinaisons : pour les robots,
// qui en comparent des centaines par coup
export function handValue(cards: Card[]): number {
    const counts = new Array<number>(15).fill(0);
    const suits: Partial<Record<Card["suit"], number[]>> = {};
    let bits = 0;
    for (const c of cards) {
        const v = RANK_VALUE[c.rank];
        counts[v]!++;
        bits |= 1 << v;
        (suits[c.suit] ??= []).push(v);
    }
    const flush = Object.values(suits).find(s => s.length >= 5);
    if (flush) {
        const top = straightTop(flush.reduce((b, v) => b | 1 << v, 0));
        if (top) return score({cat: STRAIGHT_FLUSH, values: [top]});
    }
    // valeurs présentes au moins `n` fois, de la plus forte à la plus faible, sans celles déjà prises
    const having = (n: number, taken: number[] = []) => {
        const out: number[] = [];
        for (let v = 14; v >= 2; v--) if (counts[v]! >= n && !taken.includes(v)) out.push(v);
        return out;
    };
    const quad = having(4)[0];
    if (quad) return score({cat: QUADS, values: [quad, having(1, [quad])[0]!]});
    const trips = having(3)[0];
    const pairs = having(2, trips ? [trips] : []);
    if (trips && pairs.length) return score({cat: FULL, values: [trips, pairs[0]!]});
    if (flush) return score({cat: FLUSH, values: flush.sort((a, b) => b - a).slice(0, 5)});
    const straight = straightTop(bits);
    if (straight) return score({cat: STRAIGHT, values: [straight]});
    if (trips) return score({cat: TRIPS, values: [trips, ...having(1, [trips]).slice(0, 2)]});
    if (pairs.length >= 2) return score({cat: TWO_PAIR, values: [pairs[0]!, pairs[1]!, having(1, pairs.slice(0, 2))[0]!]});
    if (pairs.length) return score({cat: PAIR, values: [pairs[0]!, ...having(1, pairs).slice(0, 3)]});
    return score({cat: HIGH, values: having(1).slice(0, 5)});
}

// Meilleure main de 5 à 7 cartes
export function bestHand(cards: Card[]): BestHand {
    let best: BestHand | null = null;
    for (const five of fives(cards)) {
        const rank = rankFive(five);
        const value = score(rank);
        if (!best || value > best.value) best = {value, name: nameOf(rank.cat, rank.values), cards: five};
    }
    return best!;
}

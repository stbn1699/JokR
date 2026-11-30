/*
 * Président (onglet Multijoueur), de 3 à 8 joueurs, jeu de 52 cartes distribué en entier.
 * - Ordre des cartes : 3 (la plus faible), 4… roi, as, 2 (la plus forte). Une carte : 0 à 51, valeur = carte / 4
 *   (0 : le 3 … 11 : l'as, 12 : le 2), couleur = carte % 4 (0 trèfle, 1 carreau, 2 cœur, 3 pique).
 * - Celui qui a le 3 de trèfle ouvre le premier pli. On ouvre avec 1 à 4 cartes de même valeur ; ensuite, chacun à son
 *   tour pose le même nombre de cartes d'une valeur plus forte, ou passe (on peut rejouer au tour suivant).
 * - Quand tous les autres joueurs passent à la suite, le pli est ramassé et le dernier à avoir joué ouvre le suivant.
 *   Un 2 ramasse le pli tout de suite : son joueur rouvre.
 * - Le premier à vider sa main est Président, le dernier Trou du cul ; la partie finit quand il ne reste qu'un joueur.
 * Chacun ne voit que sa main (`presidentView`) : les autres mains ne sont connues que par leur nombre de cartes.
 * Fonctions pures, le hasard du mélange passe par `random`.
 */

export const PRESIDENT_TWO = 12;

export type PresidentPlay = { seat: number; cards: number[] };

export type PresidentState = {
    hands: number[][];
    turn: number;
    // cartes posées dans le pli en cours, de la première à la dernière
    pile: PresidentPlay[];
    // a passé depuis son dernier coup dans ce pli (affichage)
    passed: boolean[];
    // passes à la suite depuis le dernier coup
    passes: number;
    // places dans l'ordre où les joueurs ont vidé leur main
    finished: number[];
    over: boolean;
    // dernier pli ramassé, et par qui il a été remporté (affichage du « pli ramassé »)
    cleared: PresidentPlay | null;
};

// Ce que voit un joueur (`me` : sa place, -1 pour un spectateur)
export type PresidentView = Omit<PresidentState, "hands"> & { hand: number[]; counts: number[] };

export const cardValue = (card: number) => Math.floor(card / 4);

const byValue = (a: number, b: number) => a - b;

export function presidentStart(players: number, random: (max: number) => number): PresidentState {
    const deck = Array.from({length: 52}, (_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    const hands: number[][] = Array.from({length: players}, () => []);
    deck.forEach((card, i) => hands[i % players]!.push(card));
    for (const hand of hands) hand.sort(byValue);
    // le 3 de trèfle (carte 0) ouvre
    const turn = hands.findIndex(h => h.includes(0));
    return {hands, turn, pile: [], passed: Array(players).fill(false), passes: 0, finished: [], over: false, cleared: null};
}

const active = (s: { hands: number[][] }, seat: number) => s.hands[seat]!.length > 0;

// Prochaine place encore en jeu après `seat`
function nextActive(s: { hands: number[][] }, seat: number): number {
    const n = s.hands.length;
    for (let k = 1; k <= n; k++) {
        const next = (seat + k) % n;
        if (active(s, next)) return next;
    }
    return seat;
}

// Pli ramassé : `leader` (ou le suivant en jeu s'il a fini) ouvre le pli suivant
function clear(s: PresidentState, leader: number): PresidentState {
    return {
        ...s, cleared: s.pile.at(-1) ?? null, pile: [], passes: 0, passed: s.passed.map(() => false),
        turn: active(s, leader) ? leader : nextActive(s, leader),
    };
}

// Fin de partie quand un seul joueur a encore des cartes : il est dernier
function checkOver(s: PresidentState): PresidentState {
    const left = s.hands.flatMap((h, seat) => h.length > 0 ? [seat] : []);
    if (left.length > 1) return s;
    return {...s, finished: [...s.finished, ...left], over: true};
}

// Cartes que l'on peut poser maintenant (même valeur, nombre et force selon le pli) ; null si ce n'est pas possible
export function presidentCanPlay(pile: PresidentPlay[], hand: number[], cards: number[]): boolean {
    if (cards.length < 1 || cards.length > 4 || new Set(cards).size !== cards.length) return false;
    if (!cards.every(c => hand.includes(c))) return false;
    const value = cardValue(cards[0]!);
    if (!cards.every(c => cardValue(c) === value)) return false;
    const top = pile.at(-1);
    return !top || (cards.length === top.cards.length && value > cardValue(top.cards[0]!));
}

// Action de la place `seat` : { play: [cartes] } ou { pass: true } ; null si l'action est refusée
export function presidentPlay(s: PresidentState, seat: number, move: unknown): PresidentState | null {
    if (s.over || seat !== s.turn || typeof move !== "object" || move === null) return null;
    const m = move as Record<string, unknown>;
    const hand = s.hands[seat]!;

    if (m.pass === true) {
        // on ne passe pas quand on ouvre le pli
        if (s.pile.length === 0) return null;
        const next: PresidentState = {...s, passes: s.passes + 1, passed: s.passed.map((p, i) => i === seat ? true : p)};
        // tous les autres joueurs encore en jeu ont passé : le pli est ramassé
        const last = s.pile.at(-1)!.seat;
        const others = s.hands.filter((h, i) => h.length > 0 && i !== last).length;
        if (next.passes >= others) return clear(next, last);
        return {...next, turn: nextActive(s, seat)};
    }

    if (!Array.isArray(m.play) || !m.play.every(c => typeof c === "number")) return null;
    const cards = [...m.play as number[]].sort(byValue);
    if (!presidentCanPlay(s.pile, hand, cards)) return null;

    const hands = s.hands.map((h, i) => i === seat ? h.filter(c => !cards.includes(c)) : h);
    const finished = hands[seat]!.length === 0 ? [...s.finished, seat] : s.finished;
    let next: PresidentState = {
        ...s, hands, finished, pile: [...s.pile, {seat, cards}], passes: 0, cleared: null,
        passed: s.passed.map((p, i) => i === seat ? false : p),
    };
    next = checkOver(next);
    if (next.over) return next;
    // un 2 ramasse le pli tout de suite
    if (cardValue(cards[0]!) === PRESIDENT_TWO) return clear(next, seat);
    return {...next, turn: nextActive(next, seat)};
}

// Place de chaque joueur une fois la partie finie (1 : Président), null avant
export function presidentRanks(s: PresidentState): number[] | null {
    if (!s.over) return null;
    return s.hands.map((_, seat) => s.finished.indexOf(seat) + 1);
}

export function presidentView(s: PresidentState, me: number): PresidentView {
    const {hands, ...rest} = s;
    return {...rest, hand: hands[me] ?? [], counts: hands.map(h => h.length)};
}

// Titre d'une place finale : Président, Vice-président, Neutre, Vice-trou du cul, Trou du cul
export function presidentTitle(rank: number, players: number): string {
    if (rank === 1) return "Président";
    if (rank === players) return "Trou du cul";
    if (players >= 4 && rank === 2) return "Vice-président";
    if (players >= 4 && rank === players - 1) return "Vice-trou du cul";
    return "Neutre";
}

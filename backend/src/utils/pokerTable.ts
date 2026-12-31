import {type Card, newShoe} from "./blackjack.js";
import {bestHand} from "./pokerHands.js";
import type {SettingsOf} from "./gameSettings.js";

/*
 * Poker entre joueurs (onglet Multijoueur) : règles pures, communes au serveur et au site.
 *
 * - Chacun arrive avec la même cave (`cave`) ; on ne peut pas perdre plus. `real` : ce sont de vrais crédits (l'argent
 *   lui-même est géré par services/pokerBank.ts, ici on ne compte que des jetons).
 * - Les mains s'enchaînent jusqu'à ce qu'un seul joueur ait des jetons, ou que le chef arrête la table (`closing` :
 *   la main en cours se finit d'abord, sinon il suffirait d'arrêter pour ne pas perdre).
 * - Poker fermé (« à l'ancienne ») : chacun met l'ante, 5 cartes cachées, un tour de mises, on change jusqu'à 3 cartes,
 *   un dernier tour de mises, on montre.
 * - Texas Hold'em : petite et grande blind, 2 cartes cachées, puis 3, 1 et 1 cartes communes, un tour de mises à chaque fois.
 * - Sans limite : on relance d'au moins la dernière relance, jusqu'à tous ses jetons (tapis). Un tapis plus petit que la
 *   mise ne joue que sa part (pots séparés) ; ce que personne n'a suivi est rendu.
 * - Absent (`away`, temps écoulé) : il parole si c'est gratuit, sinon il se couche ; il n'est plus servi, donc ne perd
 *   plus rien, jusqu'à ce qu'il dise « Je suis là ». Parti (`left`) : couché, il emporte les jetons qu'il lui reste.
 */

export const POKER_MIN_PLAYERS = 2;
// poker fermé : 6 × 5 cartes + 6 × 3 changées = 48, un seul jeu suffit toujours
export const POKER_MAX_PLAYERS = 6;
export const POKER_MAX_DISCARDS = 3;
export const POKER_TURN_MS = 45_000;
// âge minimum d'un compte pour miser des crédits : sinon, perdre exprès avec un compte neuf donne ses crédits de bienvenue
export const POKER_ACCOUNT_DAYS = 7;

// Jours qu'il reste à attendre avant de miser des crédits (0 : c'est bon)
export function pokerDaysLeft(createdAt: Date, now: number): number {
    return Math.max(0, Math.ceil(POKER_ACCOUNT_DAYS - (now - createdAt.getTime()) / 86_400_000));
}
// fin d'une main : le temps de lire les cartes (moins si tout le monde s'est couché)
const SHOW_MS = 8_000;
const FOLDED_MS = 3_500;

export type PokerStreet = "open" | "draw" | "last" | "preflop" | "flop" | "turn" | "river" | "showdown" | "wait";

export type PokerSeat = {
    stack: number;
    // mis dans ce tour de mises, et depuis le début de la main
    bet: number;
    total: number;
    // null : carte cachée (ce que voient les autres)
    cards: (Card | null)[];
    // servi dans cette main
    dealt: boolean;
    folded: boolean;
    // a parlé depuis la dernière relance complète
    acted: boolean;
    // cartes changées (poker fermé), null : pas encore
    drew: number | null;
    away: boolean;
    left: boolean;
    // dernière action, montrée à côté de son nom
    last: string | null;
};

export type PokerShowdown = {
    // tout le monde s'est couché : on ne montre rien
    folded: boolean;
    // jetons reçus par place, et main montrée (null : couché ou pas montré)
    wins: number[];
    hands: ({ name: string; cards: Card[] } | null)[];
};

export type PokerTableState = {
    variant: "ferme" | "holdem";
    real: boolean;
    cave: number;
    // ante du poker fermé et petite blind ; mise minimum et grande blind
    small: number;
    big: number;
    // le paquet reste sur le serveur
    deck?: Card[];
    board: Card[];
    players: PokerSeat[];
    dealer: number;
    hand: number;
    street: PokerStreet;
    // place dont c'est le tour, -1 : personne (fin de main, attente)
    turn: number;
    // mise à suivre dans ce tour, et relance minimum
    current: number;
    minRaise: number;
    // nombre d'actions (une minuterie par action)
    moves: number;
    showdown: PokerShowdown | null;
    closing: boolean;
    over: boolean;
};

type Random = (max: number) => number;

const live = (p: PokerSeat) => p.dealt && !p.folded;
const canPay = (p: PokerSeat) => !p.left && p.stack > 0;
export const pokerPot = (s: PokerTableState) => s.players.reduce((sum, p) => sum + p.total, 0);

// Première place qui convient, en partant de `from` (comprise) ; -1 : aucune
function seatFrom(s: PokerTableState, from: number, ok: (p: PokerSeat, seat: number) => boolean): number {
    const n = s.players.length;
    for (let i = 0; i < n; i++) {
        const seat = (from + i + n) % n;
        if (ok(s.players[seat]!, seat)) return seat;
    }
    return -1;
}

function pay(p: PokerSeat, amount: number) {
    const paid = Math.min(p.stack, amount);
    p.stack -= paid;
    p.bet += paid;
    p.total += paid;
}

export function pokerStart(round: number, players: number, random: Random, settings: SettingsOf<"poker">): PokerTableState {
    const cave = Number(settings.cave);
    const s: PokerTableState = {
        variant: settings.variant, real: settings.stakes === "credits", cave, small: cave / 100, big: cave / 50,
        board: [], dealer: (round % players) - 1, hand: 0, street: "wait", turn: -1, current: 0, minRaise: 0, moves: 0,
        showdown: null, closing: false, over: false,
        players: Array.from({length: players}, () => ({
            stack: cave, bet: 0, total: 0, cards: [], dealt: false, folded: false, acted: false, drew: null, away: false, left: false, last: null,
        })),
    };
    nextHand(s, random);
    return s;
}

function nextHand(s: PokerTableState, random: Random) {
    const present = s.players.filter(p => canPay(p) && !p.away).length;
    s.showdown = null;
    s.board = [];
    s.turn = -1;
    for (const p of s.players) Object.assign(p, {bet: 0, total: 0, cards: [], dealt: false, folded: false, acted: false, drew: null, last: null});
    if (present < POKER_MIN_PLAYERS) {
        s.street = "wait";
        return;
    }
    for (const p of s.players) p.dealt = canPay(p) && !p.away;
    s.hand++;
    s.deck = newShoe(random, 1);
    s.dealer = seatFrom(s, s.dealer + 1, p => p.dealt);
    const after = (seat: number) => seatFrom(s, seat + 1, p => p.dealt);
    const count = s.variant === "ferme" ? 5 : 2;
    for (const p of s.players) if (p.dealt) p.cards = s.deck.splice(-count);
    s.minRaise = s.big;
    if (s.variant === "ferme") {
        for (const p of s.players) if (p.dealt) {
            pay(p, s.small);
            // l'ante ne compte pas dans la mise à suivre
            p.bet = 0;
        }
        s.current = 0;
        s.street = "open";
        run(s, s.dealer + 1);
        return;
    }
    // à deux, le donneur a la petite blind et parle en premier
    const small = present === 2 ? s.dealer : after(s.dealer);
    const big = after(small);
    pay(s.players[small]!, s.small);
    s.players[small]!.last = "Petite blind";
    pay(s.players[big]!, s.big);
    s.players[big]!.last = "Grande blind";
    s.current = s.big;
    s.street = "preflop";
    run(s, big + 1);
}

// Ce joueur doit encore parler : il n'a pas suivi, ou il peut miser et quelqu'un peut lui répondre
const mustAct = (s: PokerTableState, p: PokerSeat) => live(p) && p.stack > 0
    && (p.bet < s.current || (!p.acted && s.players.some(q => q !== p && live(q) && q.stack > 0)));

// Avance jusqu'au prochain joueur qui a un choix à faire, ou jusqu'à la fin de la main
function run(s: PokerTableState, from: number) {
    for (;;) {
        if (s.players.filter(live).length <= 1) return award(s);
        const drawing = s.street === "draw";
        const seat = seatFrom(s, from, p => drawing ? live(p) && p.drew === null : mustAct(s, p));
        if (seat < 0) {
            if (s.street === "last" || s.street === "river") return award(s);
            nextStreet(s);
            from = s.dealer + 1;
            continue;
        }
        const p = s.players[seat]!;
        if (!p.away && !p.left) {
            s.turn = seat;
            return;
        }
        // absent : servi, parole, ou couché
        if (drawing) p.drew = 0;
        else if (p.bet >= s.current) p.acted = true;
        else p.folded = true;
        from = seat + 1;
    }
}

function nextStreet(s: PokerTableState) {
    for (const p of s.players) {
        p.bet = 0;
        p.acted = false;
        if (live(p) && p.stack > 0) p.last = null;
    }
    s.current = 0;
    s.minRaise = s.big;
    const next: Partial<Record<PokerStreet, PokerStreet>> = {open: "draw", draw: "last", preflop: "flop", flop: "turn", turn: "river"};
    s.street = next[s.street]!;
    if (s.variant === "holdem") s.board.push(...s.deck!.splice(s.street === "flop" ? -3 : -1));
}

// Fin de la main : ce que personne n'a suivi est rendu, puis chaque pot va à la meilleure main qui y a droit
function award(s: PokerTableState) {
    const players = s.players;
    const totals = players.map(p => p.total).sort((a, b) => b - a);
    const top = players.find(p => p.total === totals[0])!;
    const extra = totals[0]! - (totals[1] ?? 0);
    if (extra > 0 && live(top)) {
        top.stack += extra;
        top.total -= extra;
    }

    const inHand = players.flatMap((p, seat) => live(p) ? [seat] : []);
    const folded = inHand.length === 1;
    const hands = players.map((p, seat) => folded || !inHand.includes(seat) ? null : bestHand([...p.cards as Card[], ...s.board]));
    const wins = players.map(() => 0);
    const levels = [...new Set(inHand.map(seat => players[seat]!.total))].sort((a, b) => a - b);
    let from = 0;
    levels.forEach((level, i) => {
        // le dernier pot prend aussi ce qu'un joueur couché a mis de plus
        const cap = i === levels.length - 1 ? Infinity : level;
        const pot = players.reduce((sum, p) => sum + Math.max(0, Math.min(p.total, cap) - from), 0);
        from = level;
        const eligible = inHand.filter(seat => players[seat]!.total >= level);
        const best = Math.max(...eligible.map(seat => hands[seat]?.value ?? 0));
        const winners = eligible.filter(seat => (hands[seat]?.value ?? 0) === best);
        const share = Math.floor(pot / winners.length);
        // jetons qui ne se partagent pas : aux gagnants assis juste après le donneur
        const n = players.length;
        winners.sort((a, b) => (a - s.dealer - 1 + n) % n - (b - s.dealer - 1 + n) % n)
            .forEach((seat, k) => wins[seat]! += share + (k < pot - share * winners.length ? 1 : 0));
    });
    wins.forEach((w, seat) => players[seat]!.stack += w);
    s.showdown = {folded, wins, hands: hands.map(h => h && {name: h.name, cards: h.cards})};
    s.street = "showdown";
    s.turn = -1;
}

// Ce que peut faire la place `seat` à son tour (tour de mises)
export function pokerOptions(s: PokerTableState, seat: number) {
    const p = s.players[seat]!;
    const toCall = Math.min(p.stack, Math.max(0, s.current - p.bet));
    const maxTo = p.bet + p.stack;
    const others = s.players.some((q, i) => i !== seat && live(q) && q.stack > 0);
    return {
        toCall, maxTo,
        // relance minimum, ou tapis s'il ne reste pas assez
        minTo: Math.min(maxTo, s.current + s.minRaise),
        // après une relance incomplète (un petit tapis), ceux qui avaient déjà parlé ne peuvent que suivre
        canRaise: others && !p.acted && maxTo > s.current,
    };
}

// Action de la place `seat` ; null si elle est refusée
export function pokerPlay(prev: PokerTableState, seat: number, move: unknown, random: Random): PokerTableState | null {
    if (prev.over || typeof move !== "object" || move === null) return null;
    const m = move as { type?: unknown; to?: unknown; discard?: unknown };
    const s = structuredClone(prev);
    const p = s.players[seat];
    if (!p || p.left) return null;

    if (m.type === "leave") {
        p.left = true;
        p.last = "Parti";
        if (s.players.filter(canPay).length < POKER_MIN_PLAYERS && (s.street === "wait")) s.over = true;
        if (s.street === "wait" || s.street === "showdown") return s;
        const wasLive = live(p);
        p.folded = true;
        s.moves++;
        if (wasLive && (s.turn === seat || s.players.filter(live).length === 1)) run(s, seat + 1);
        return s;
    }
    if (m.type === "back") {
        if (!p.away) return null;
        p.away = false;
        if (s.street === "wait") nextHand(s, random);
        return s;
    }

    if (seat !== s.turn) return null;
    p.away = false;
    if (s.street === "draw") {
        const discard = m.discard;
        if (m.type !== "draw" || !Array.isArray(discard) || discard.length > POKER_MAX_DISCARDS || new Set(discard).size !== discard.length
            || !discard.every(i => Number.isInteger(i) && i >= 0 && i < 5)) return null;
        for (const i of discard as number[]) p.cards[i] = s.deck!.pop()!;
        p.drew = discard.length;
        p.last = discard.length === 0 ? "Servi" : `${discard.length} carte${discard.length > 1 ? "s" : ""}`;
    } else {
        const {toCall, minTo, maxTo, canRaise} = pokerOptions(s, seat);
        if (m.type === "fold") {
            p.folded = true;
            p.last = "Couché";
        } else if (m.type === "check") {
            if (toCall > 0) return null;
            p.last = "Parole";
        } else if (m.type === "call") {
            if (toCall === 0) return null;
            pay(p, toCall);
            p.last = p.stack === 0 ? "Tapis" : "Suit";
        } else if (m.type === "raise") {
            const to = m.to;
            if (!canRaise || typeof to !== "number" || !Number.isInteger(to) || to < minTo || to > maxTo) return null;
            const bet = s.current === 0;
            const raise = to - s.current;
            pay(p, to - p.bet);
            // relance complète : tout le monde peut relancer de nouveau
            if (raise >= s.minRaise) {
                s.minRaise = raise;
                for (const q of s.players) q.acted = false;
            }
            s.current = to;
            p.last = p.stack === 0 ? "Tapis" : bet ? `Mise ${to}` : `Relance à ${to}`;
        } else return null;
        p.acted = true;
    }
    s.moves++;
    run(s, seat + 1);
    return s;
}

// Minuterie en cours : `key` change à chaque action ; null : on n'attend rien
export function pokerClock(s: PokerTableState): { key: string; ms: number } | null {
    if (s.over) return null;
    if (s.turn >= 0) return {key: `${s.hand}:${s.moves}:${s.turn}`, ms: POKER_TURN_MS};
    return s.showdown ? {key: `${s.hand}:fin`, ms: s.showdown.folded ? FOLDED_MS : SHOW_MS} : null;
}

// Minuterie écoulée : le joueur dont c'est le tour est absent ; en fin de main, la suivante est donnée ou la table finit
export function pokerTick(prev: PokerTableState, random: Random): PokerTableState {
    const s = structuredClone(prev);
    if (s.turn >= 0) {
        const p = s.players[s.turn]!;
        p.away = true;
        p.last = "Absent";
        s.moves++;
        run(s, s.turn);
    } else if (s.closing || s.players.filter(canPay).length < POKER_MIN_PLAYERS) s.over = true;
    else nextHand(s, random);
    return s;
}

// Le chef arrête la table : tout de suite entre deux mains, sinon à la fin de celle-ci
export function pokerClose(prev: PokerTableState): PokerTableState {
    return {...prev, closing: true, over: prev.over || prev.street === "wait" || prev.street === "showdown"};
}

// Table arrêtée net (salon fermé, administrateur) : la main en cours est annulée, chacun reprend ses mises
export const pokerRefunds = (s: PokerTableState): number[] =>
    s.players.map(p => p.stack + (s.street === "showdown" || s.street === "wait" ? 0 : p.total));

// Classement par jetons restants, une fois la table finie
export const pokerRanks = (s: PokerTableState): number[] | null =>
    s.over ? s.players.map(p => 1 + s.players.filter(q => q.stack > p.stack).length) : null;

// Gagné ou perdu par rapport à la cave
export const pokerGains = (s: PokerTableState): number[] => s.players.map(p => p.stack - s.cave);

// Ce que voit la place `seat` (-1 : spectateur) : ses cartes, et celles montrées en fin de main
export function pokerView(s: PokerTableState, seat: number): PokerTableState {
    const view: PokerTableState = {
        ...s, players: s.players.map((p, i) => i === seat || s.showdown?.hands[i] ? p : {...p, cards: p.cards.map(() => null)}),
    };
    delete view.deck;
    return view;
}

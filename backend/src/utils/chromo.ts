import {defaultSettings, type SettingsOf} from "./gameSettings.js";

/*
 * Chromo (onglet Multijoueur), de 2 à 8 joueurs : jeu de cartes à couleurs, notre version de la mécanique classique
 * (nom, cartes et mots à nous). Plan et décisions : note « JokR – Chromo » du vault.
 *
 * Paquet de 108 cartes, chacune a un numéro fixe (0 à 107) :
 * - pour chaque couleur c (0 violet, 1 orange, 2 turquoise, 3 rose), les cartes c × 25 + k :
 *   k = 0 : le 0 ; k = 1 à 9 et 10 à 18 : deux fois les chiffres 1 à 9 ; 19-20 : +2 ; 21-22 : Demi-tour ; 23-24 : Saute
 * - 100 à 103 : Caméléon (choisit la couleur) ; 104 à 107 : Caméléon +4
 *
 * Règles classiques :
 * - 7 cartes chacun ; la première carte de la pioche est retournée (un Caméléon +4 est remis dans la pioche).
 *   Un Caméléon retourné : le premier joueur pose ce qu'il veut. Une action s'applique au premier joueur.
 * - On pose une carte de la couleur en cours, ou du même chiffre / symbole que la carte du dessus, ou un Caméléon
 *   (le Caméléon +4 est permis à tout moment, sans contestation).
 * - Sinon on pioche 1 carte (une fois par tour) : si elle se pose, on peut la poser tout de suite ou la garder.
 * - Cumul (`stack`) : sous un +2 on peut poser un +2 ou un Caméléon +4, sous un +4 seulement un
 *   Caméléon +4 ; la note s'additionne, celui qui ne renvoie pas pioche le tout et passe son tour.
 *   Sans cumul, la note est piochée tout de suite par le joueur visé, qui passe son tour.
 * - À 2 joueurs, le Demi-tour fait passer le tour de l'autre (on rejoue).
 * - Le premier qui n'a plus de carte gagne (s'il finit sur un +2 ou un +4, le suivant pioche quand même) ; les autres
 *   sont classés par les points qui leur restent en main (chiffre : sa valeur, action : 20, Caméléon : 50).
 * - La pioche vide est refaite avec la défausse, sauf la carte du dessus.
 * Réglages (gameSettings.ts) : cumul interdit ou seulement entre cartes identiques (`stackSame`), 5 ou 10 cartes au
 * départ (`handSize`), piocher jusqu'à une carte qui se pose (`drawUntil`), et deux variantes :
 * - course aux points : le salon enchaîne les manches et additionne les points des mains restantes (services/rooms.ts) ;
 * - élimination (`limit`) : qui a CHROMO_LIMIT cartes ou plus en main quitte la manche (`out`), ses cartes vont sous la
 *   pioche. On gagne en vidant sa main, ou en restant le dernier.
 * Chacun ne voit que sa main (`chromoView`). Fonctions pures, le hasard passe par `random`.
 */

export const CHROMO_COLORS = ["violet", "orange", "turquoise", "rose"] as const;
export const CHROMO_CARDS = 108;
export const CHROMO_HAND = 7;
// élimination : autant de cartes en main, ou plus, et on quitte la manche
export const CHROMO_LIMIT = 20;
export const CHROMO_MIN_PLAYERS = 2;
export const CHROMO_MAX_PLAYERS = 8;

export type ChromoAction = "plus2" | "demitour" | "saute";
export type ChromoWild = "cameleon" | "cameleon4";
// chiffre (0 à 9), action ou Caméléon
export type ChromoKind = number | ChromoAction | ChromoWild;
// couleur : 0 à 3, null pour un Caméléon
export type ChromoCard = { color: number | null; kind: ChromoKind };

const ACTIONS: ChromoAction[] = ["plus2", "plus2", "demitour", "demitour", "saute", "saute"];

export function chromoCard(id: number): ChromoCard {
    if (id >= 104) return {color: null, kind: "cameleon4"};
    if (id >= 100) return {color: null, kind: "cameleon"};
    const color = Math.floor(id / 25), k = id % 25;
    if (k === 0) return {color, kind: 0};
    if (k <= 18) return {color, kind: (k - 1) % 9 + 1};
    return {color, kind: ACTIONS[k - 19]!};
}

// Nom du fichier SVG de la carte dans un skin (public/chromo/<skin>/<nom>.svg)
export function chromoFace(id: number): string {
    const {color, kind} = chromoCard(id);
    return color === null ? String(kind) : `${CHROMO_COLORS[color]}-${kind}`;
}

// Points d'une carte restée en main à la fin
export function chromoCardPoints(id: number): number {
    const {kind} = chromoCard(id);
    return typeof kind === "number" ? kind : kind === "cameleon" || kind === "cameleon4" ? 50 : 20;
}

export const chromoHandPoints = (hand: number[]) => hand.reduce((sum, id) => sum + chromoCardPoints(id), 0);

// Ce qui vient de se passer (pour l'animer et l'annoncer) ; `n` : numéro du coup, il change à chaque fois
export type ChromoEvent =
    | { n: number; seat: number; type: "play"; card: number; color: number | null }
    | { n: number; seat: number; type: "draw"; count: number; pending: boolean }
    | { n: number; seat: number; type: "keep" }
    | { n: number; seat: number; type: "start"; card: number }
    | { n: number; seat: number; type: "reshuffle" }
    | { n: number; seat: number; type: "out"; count: number };

export type ChromoState = {
    hands: number[][];
    // pioche (la carte du dessus est la dernière)
    deck: number[];
    // défausse (la carte du dessus est la dernière)
    discard: number[];
    // couleur en cours ; null : tout se pose (Caméléon retourné au départ)
    color: number | null;
    turn: number;
    // sens du jeu : 1 (places croissantes) ou -1
    dir: 1 | -1;
    // cartes à piocher par le joueur dont c'est le tour (cumul en cours), et la carte qui l'a lancé
    pending: number;
    pendingKind: "plus2" | "cameleon4" | null;
    // carte que le joueur dont c'est le tour vient de piocher et peut encore poser (sinon il la garde)
    drawn: number | null;
    // réglage : le cumul des +2 / +4 est permis
    stack: boolean;
    // cumul seulement entre cartes identiques (+2 sur +2, +4 sur +4)
    stackSame: boolean;
    handSize: number;
    // on pioche jusqu'à une carte qui se pose
    drawUntil: boolean;
    // élimination : cartes en main qui éliminent (null : personne n'est éliminé), et places éliminées, dans l'ordre
    limit: number | null;
    out: number[];
    dealer: number;
    winner: number | null;
    // couleurs que chaque joueur n'a pas suivies (il a pioché au lieu de poser) : c'est public, les robots s'en servent
    voids: number[][];
    events: ChromoEvent[];
};

// joueurs encore dans la manche
const n = (s: ChromoState) => s.hands.length - s.out.length;
// place `steps` joueurs plus loin, en sautant les éliminés
export function chromoNext(s: Pick<ChromoState, "hands" | "dir" | "out">, seat: number, steps = 1): number {
    const total = s.hands.length;
    if (s.out.length >= total) return seat;
    for (let left = steps; left > 0;) {
        seat = (seat + s.dir + total) % total;
        if (!s.out.includes(seat)) left--;
    }
    return seat;
}
const nextSeat = chromoNext;
const lastN = (s: ChromoState) => s.events.at(-1)?.n ?? 0;
// un événement sans son numéro (Omit appliqué à chaque sorte d'événement)
type NewEvent = ChromoEvent extends infer E ? E extends ChromoEvent ? Omit<E, "n"> : never : never;
const withEvent = (s: ChromoState, e: NewEvent): ChromoState =>
    ({...s, events: [...s.events, {...e, n: lastN(s) + 1} as ChromoEvent].slice(-6)});

function shuffle(cards: number[], random: (max: number) => number): number[] {
    const deck = [...cards];
    for (let i = deck.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    return deck;
}

// `seat` pioche `count` cartes ; la pioche vide est refaite avec la défausse (sauf la carte du dessus)
function drawCards(s: ChromoState, seat: number, count: number, random: (max: number) => number): { s: ChromoState; cards: number[] } {
    let deck = [...s.deck], discard = s.discard;
    let reshuffled = false;
    const cards: number[] = [];
    for (let i = 0; i < count; i++) {
        if (deck.length === 0 && discard.length > 1) {
            deck = shuffle(discard.slice(0, -1), random);
            discard = discard.slice(-1);
            reshuffled = true;
        }
        const card = deck.pop();
        if (card === undefined) break;
        cards.push(card);
    }
    let next: ChromoState = {...s, deck, discard, hands: s.hands.map((h, i) => i === seat ? [...h, ...cards] : h)};
    if (reshuffled) next = withEvent(next, {seat, type: "reshuffle"});
    return {s: next, cards};
}

// `seat` vient de piocher : trop de cartes, il est éliminé (ses cartes vont sous la pioche) ; le dernier en jeu gagne
function eliminate(s: ChromoState, seat: number): ChromoState {
    const hand = s.hands[seat]!;
    if (s.limit === null || hand.length < s.limit || s.out.includes(seat)) return s;
    const out = [...s.out, seat];
    const next = withEvent({
        ...s, out, deck: [...hand, ...s.deck], hands: s.hands.map((h, i) => i === seat ? [] : h),
    }, {seat, type: "out", count: hand.length});
    if (s.hands.length - out.length > 1) return next;
    return {...next, pending: 0, pendingKind: null, drawn: null, winner: s.hands.findIndex((_, i) => !out.includes(i))};
}

export type ChromoRules = Omit<SettingsOf<"chromo">, "first" | "target">;

export function chromoStart(round: number, players: number, random: (max: number) => number, rules: ChromoRules = defaultSettings("chromo")): ChromoState {
    const handSize = Number(rules.hand);
    const deck = shuffle(Array.from({length: CHROMO_CARDS}, (_, i) => i), random);
    const hands: number[][] = Array.from({length: players}, () => []);
    for (let k = 0; k < handSize; k++) for (const hand of hands) hand.push(deck.pop()!);
    // la première carte retournée : un Caméléon +4 retourne dans la pioche, à une place au hasard
    let first = deck.pop()!;
    while (chromoCard(first).kind === "cameleon4") {
        deck.splice(random(deck.length + 1), 0, first);
        first = deck.pop()!;
    }
    const dealer = ((round % players) + players) % players;
    let s: ChromoState = {
        hands, deck, discard: [first], color: chromoCard(first).color, turn: 0, dir: 1, pending: 0, pendingKind: null,
        drawn: null, stack: rules.stack !== "non", stackSame: rules.stack === "identique", handSize, drawUntil: rules.draw === "jusqua",
        limit: rules.variant === "elimination" ? CHROMO_LIMIT : null, out: [], dealer, winner: null, voids: hands.map(() => []), events: [],
    };
    s = withEvent(s, {seat: dealer, type: "start", card: first});
    // Demi-tour retourné : le donneur commence, et le jeu tourne dans l'autre sens
    if (chromoCard(first).kind === "demitour") return {...s, dir: -1, turn: dealer};
    // les autres cartes agissent comme si le donneur les avait posées
    return afterPlay(s, dealer, first, random);
}

// La carte du dessus vient d'être posée par `seat` (ou retournée par le donneur) : son effet, et à qui le tour
function afterPlay(s: ChromoState, seat: number, card: number, random: (max: number) => number): ChromoState {
    const {kind} = chromoCard(card);
    if (kind === "plus2" || kind === "cameleon4") {
        const pending = s.pending + (kind === "plus2" ? 2 : 4);
        const target = nextSeat(s, seat);
        if (s.stack) return {...s, pending, pendingKind: kind, turn: target};
        // sans cumul : le joueur visé pioche tout de suite et passe son tour
        const drawn = drawCards({...s, pending: 0, pendingKind: null}, target, pending, random);
        const after = eliminate(withEvent(drawn.s, {seat: target, type: "draw", count: drawn.cards.length, pending: true}), target);
        return {...after, turn: nextSeat(after, target)};
    }
    if (kind === "saute") return {...s, turn: nextSeat(s, seat, 2)};
    if (kind === "demitour") {
        const dir = (s.dir === 1 ? -1 : 1) as 1 | -1;
        // à 2 joueurs, il rejoue
        if (n(s) === 2) return {...s, dir, turn: seat};
        return {...s, dir, turn: nextSeat({...s, dir}, seat)};
    }
    return {...s, turn: nextSeat(s, seat)};
}

// La carte `card` peut-elle être posée maintenant (sans regarder à qui est le tour ni la main)
export function chromoCanPlay(s: Pick<ChromoState, "discard" | "color" | "pending" | "pendingKind" | "stack" | "stackSame">, card: number): boolean {
    const {color, kind} = chromoCard(card);
    if (s.pending > 0) {
        if (!s.stack) return false;
        if (s.stackSame) return kind === s.pendingKind;
        return kind === "cameleon4" || (s.pendingKind === "plus2" && kind === "plus2");
    }
    if (color === null || s.color === null) return true;
    const top = chromoCard(s.discard.at(-1)!);
    return color === s.color || kind === top.kind;
}

// Cartes de la main du joueur dont c'est le tour qu'il peut poser (après une pioche : seulement la carte piochée)
export function chromoPlayable(s: ChromoState): number[] {
    if (s.winner !== null) return [];
    const hand = s.drawn !== null ? [s.drawn] : s.hands[s.turn]!;
    return hand.filter(card => chromoCanPlay(s, card));
}

export const chromoOver = (s: ChromoState) => s.winner !== null;

// Action de la place `seat` : { play: carte, color? } (color : 0 à 3, pour un Caméléon), { draw: true }, { keep: true }
export function chromoPlay(s: ChromoState, seat: number, move: unknown, random: (max: number) => number): ChromoState | null {
    if (s.winner !== null || seat !== s.turn || typeof move !== "object" || move === null) return null;
    const m = move as Record<string, unknown>;
    const hand = s.hands[seat]!;

    if (m.draw === true) {
        if (s.drawn !== null) return null;
        // cumul en cours : il pioche toute la note et passe son tour
        if (s.pending > 0) {
            const drawn = drawCards(s, seat, s.pending, random);
            const next = eliminate({...withEvent(drawn.s, {seat, type: "draw", count: drawn.cards.length, pending: true}), pending: 0, pendingKind: null}, seat);
            return {...next, turn: nextSeat(next, seat)};
        }
        let drawn = drawCards(s, seat, 1, random);
        let count = drawn.cards.length;
        // réglage : on continue jusqu'à une carte qui se pose (ou l'élimination, ou plus rien à piocher)
        while (s.drawUntil && drawn.cards.length > 0 && !chromoCanPlay(s, drawn.cards[0]!) && (s.limit === null || hand.length + count < s.limit)) {
            drawn = drawCards(drawn.s, seat, 1, random);
            count += drawn.cards.length;
        }
        // il n'a pas suivi la couleur en cours
        const voids = s.color === null ? s.voids
            : s.voids.map((v, i) => i === seat && !v.includes(s.color!) ? [...v, s.color!] : v);
        const next = eliminate(withEvent({...drawn.s, voids}, {seat, type: "draw", count, pending: false}), seat);
        if (next.out.includes(seat)) return {...next, turn: nextSeat(next, seat)};
        const card = drawn.cards[0];
        // la carte piochée se pose : il choisit (la poser ou la garder) ; sinon le tour passe
        if (card !== undefined && chromoCanPlay(next, card)) return {...next, drawn: card};
        return {...next, turn: nextSeat(s, seat)};
    }

    if (m.keep === true) {
        if (s.drawn === null) return null;
        return {...withEvent(s, {seat, type: "keep"}), drawn: null, turn: nextSeat(s, seat)};
    }

    const card = m.play;
    if (typeof card !== "number" || !Number.isInteger(card) || !hand.includes(card)) return null;
    if (s.drawn !== null && card !== s.drawn) return null;
    if (!chromoCanPlay(s, card)) return null;
    const info = chromoCard(card);
    let color = info.color;
    if (color === null) {
        if (typeof m.color !== "number" || !Number.isInteger(m.color) || m.color < 0 || m.color > 3) return null;
        color = m.color;
    }

    const hands = s.hands.map((h, i) => i === seat ? h.filter(c => c !== card) : h);
    // il suit cette couleur : elle n'est plus « manquante »
    const voids = info.color === null ? s.voids : s.voids.map((v, i) => i === seat ? v.filter(c => c !== info.color) : v);
    let next: ChromoState = withEvent({...s, hands, voids, discard: [...s.discard, card], color, drawn: null}, {seat, type: "play", card, color: info.color === null ? color : null});

    if (hands[seat]!.length === 0) {
        // fini sur un +2 ou un +4 : le suivant pioche quand même la note
        if (info.kind === "plus2" || info.kind === "cameleon4") {
            const target = nextSeat(s, seat);
            const drawn = drawCards(next, target, s.pending + (info.kind === "plus2" ? 2 : 4), random);
            next = withEvent(drawn.s, {seat: target, type: "draw", count: drawn.cards.length, pending: true});
        }
        return {...next, pending: 0, pendingKind: null, winner: seat};
    }
    return afterPlay(next, seat, card, random);
}

// Points restés en main (le gagnant : 0)
export const chromoPoints = (s: ChromoState) => s.hands.map(chromoHandPoints);

// Place de chaque joueur une fois la partie finie : le gagnant 1er, les autres selon leurs points (moins = mieux),
// puis les éliminés, le dernier sorti devant
export function chromoRanks(s: ChromoState): number[] | null {
    if (s.winner === null) return null;
    const points = chromoPoints(s);
    const inPlay = points.length - s.out.length;
    return points.map((p, seat) => seat === s.winner ? 1
        : s.out.includes(seat) ? inPlay + s.out.length - s.out.indexOf(seat)
            : 2 + points.filter((q, other) => other !== s.winner && other !== seat && !s.out.includes(other) && q < p).length);
}

// Ce que voit la place `me` (-1 : spectateur) : sa main, le nombre de cartes des autres, la carte du dessus
/**
 * Durées des animations du plateau, en ms (src/Components/Multi/chromoFx.ts). Elles sont ici pour que le serveur fasse
 * attendre les robots exactement le temps des animations (chromoPause) : changer une durée ici change les deux.
 */
export const CHROMO_FX = {
    intro: 400, // le plateau finit d'arriver avant le mélange
    shuffle: 950, // mélange du paquet
    deal: 480, // vol d'une carte distribuée
    dealGap: (cards: number) => Math.min(90, Math.max(45, 2000 / cards)), // écart entre deux cartes distribuées
    play: 750, // vol d'une carte posée
    draw: 620, // vol d'une carte piochée
    drawGap: 170, // écart entre deux cartes piochées d'un coup
    drawMax: 8, // au-delà, les cartes piochées arrivent sans voler
    reshuffleCards: 5, // cartes de la défausse qui repartent dans la pioche
    reshuffleGap: 70,
} as const;

/** Temps laissé aux animations avant le coup d'un robot : la donne au début, sinon le vol des cartes du dernier coup. */
export function chromoPause(s: Pick<ChromoState, "events" | "hands" | "handSize">): number {
    const fx = CHROMO_FX;
    // une élimination suit la pioche qui l'a causée : c'est elle qu'on voit voler
    const last = s.events.filter(e => e.type !== "out").at(-1);
    if (!last) return 0;
    if (last.type === "start") {
        const cards = s.hands.reduce((sum, h) => sum + Math.min(h.length, s.handSize), 0);
        return fx.intro + fx.shuffle + cards * fx.dealGap(cards) + fx.deal + fx.play;
    }
    if (last.type === "draw") return fx.draw + (Math.min(last.count, fx.drawMax) - 1) * fx.drawGap + 200;
    if (last.type === "reshuffle") return fx.reshuffleCards * fx.reshuffleGap + fx.draw + fx.shuffle;
    return fx.play + 200;
}

export type ChromoView = Omit<ChromoState, "hands" | "deck" | "discard" | "drawn"> & {
    hand: number[]; counts: number[]; deckCount: number; top: number; discardCount: number;
    // la carte sous celle du dessus (on la voit pendant qu'une carte vole vers la défausse), null s'il n'y en a pas
    under: number | null;
    // la carte piochée (seulement pour celui qui l'a piochée), et s'il en a une en attente
    drawn: number | null; hasDrawn: boolean;
    // partie finie : les mains de tout le monde (écran de résultat), null avant
    revealed: number[][] | null;
};

export function chromoView(s: ChromoState, me: number): ChromoView {
    const {hands, deck, discard, drawn, ...rest} = s;
    return {
        ...rest, hand: hands[me] ?? [], counts: hands.map(h => h.length), deckCount: deck.length, top: discard.at(-1)!, under: discard.at(-2) ?? null,
        discardCount: discard.length, drawn: me === s.turn ? drawn : null, hasDrawn: drawn !== null,
        revealed: s.winner !== null ? hands : null,
    };
}

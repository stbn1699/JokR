import {defaultSettings, type SettingsOf} from "./gameSettings.js";
import {BALL_R, type Balls, MAX_SPEED, POCKETS, type Pos, type ShotResult, simulate, TABLE_H, TABLE_W} from "./billardPhysics.js";

/*
 * Billard (onglet Multijoueur), deux joueurs, billes rouges et jaunes.
 * Jeu de la 8 :
 * - 15 billes en triangle (la 8 au centre, une rouge et une jaune aux coins du fond), la blanche « en main » derrière
 *   la ligne de casse pour la casse ; qui casse change à chaque partie.
 * - Table ouverte jusqu'à ce qu'un joueur rentre une bille après la casse : il prend son groupe (rouges 1 à 7 ou
 *   jaunes 9 à 15), l'autre prend le second.
 * - On rejoue tant qu'on rentre une bille de son groupe (table ouverte : n'importe laquelle sauf la 8) sans faute.
 * - Fautes : blanche tombée, aucune bille touchée, première bille touchée pas de son groupe (la 8 quand on joue la 8 ;
 *   pas la 8 sur table ouverte), aucune bille rentrée ni bande touchée après le contact. Après une faute, l'adversaire
 *   a la blanche en main n'importe où.
 * - La 8 : rentrée une fois son groupe fini et sans faute, on gagne ; rentrée trop tôt ou avec une faute, on perd.
 *   Rentrée à la casse, elle est replacée.
 * - Simplifications : pas de casse « en règle » imposée.
 * Réglages (gameSettings.ts, gardés dans l'état : `rules`) :
 * - la 8 : poche annoncée (`pocket` dans le coup), poche opposée à celle de sa dernière bille (`eightPocket`), ou après
 *   une ou deux bandes touchées par la 8. Rentrée autrement, on perd ;
 * - 8 rentrée à la casse : replacée, gagne ou perd ; 7 billes au lieu de 15 ; dispositions de départ (`rack`) ;
 * - après une faute : blanche en main partout, derrière la ligne, ou « deux coups » (`extra` : l'adversaire peut manquer
 *   une fois ; la blanche reste où elle est, sauf tombée : derrière la ligne) ;
 * - effets interdits (l'effet du coup est ignoré) ; l'aide de visée ne concerne que l'affichage.
 * Jeu de la 9 : 9 billes en losange, la 1 au sommet, la 9 au centre. On touche toujours la plus petite en premier ;
 * rentrer une bille fait rejouer, rentrer la 9 sans faute gagne. La 9 rentrée sur une faute est replacée.
 * À la suite : on touche la plus petite en premier, et seule la suite 1, 2, 3… compte (`score`, un point par bille) ;
 * une bille rentrée hors de son tour, ou sur une faute, est replacée. Le premier à plus de la moitié des billes gagne.
 * Un coup : { dir: {x, y}, power (0 à 1), place?: {x, y}, spin?: {x, y}, pocket? } (place : la blanche, quand on l'a en
 * main ; spin : l'effet, point frappé sur la blanche dans le disque de rayon 1, voir billardPhysics.ts).
 * Fonctions pures, le hasard du triangle passe par `random`.
 */

export type BillardGroup = "red" | "yellow";
export type BillardFoul = "scratch" | "no-hit" | "wrong-first" | "no-rail";

export const groupOf = (ball: number): BillardGroup | null => ball >= 1 && ball <= 7 ? "red" : ball >= 9 && ball <= 15 ? "yellow" : null;
export const GROUP_BALLS: Record<BillardGroup, number[]> = {red: [1, 2, 3, 4, 5, 6, 7], yellow: [9, 10, 11, 12, 13, 14, 15]};

// La blanche se place derrière cette ligne pour la casse
export const KITCHEN_X = TABLE_W / 4;
export const FOOT_SPOT: Pos = {x: TABLE_W * 3 / 4, y: TABLE_H / 2};
const MIN_POWER = 0.03;

// Dernier coup joué (rejoué en animation par le navigateur)
export type BillardShot = {
    seat: 0 | 1;
    // billes au moment du coup (blanche placée comprise), direction (longueur 1) et vitesse
    from: Balls;
    dir: Pos;
    speed: number;
    // effet donné (absent : frappée au centre)
    spin?: Pos;
    pocketed: number[];
    foul: BillardFoul | null;
    steps: number;
};

export type BillardRules = Omit<SettingsOf<"billard">, "match" | "first" | "bet">;

export type BillardState = {
    rules: BillardRules;
    balls: Balls;
    turn: 0 | 1;
    // groupe de chaque place (null : table ouverte)
    groups: [BillardGroup, BillardGroup] | null;
    // blanche en main (à placer avant de jouer) ; derrière la ligne de casse pour la casse
    ballInHand: boolean;
    kitchen: boolean;
    breakShot: boolean;
    winner: 0 | 1 | null;
    // jeu de la 8, poche opposée : la poche où chaque place doit rentrer la 8 (null : pas encore connue)
    eightPocket: [number | null, number | null];
    // « deux coups » : le joueur dont c'est le tour peut encore manquer une fois
    extra: boolean;
    // à la suite : billes rentrées par chaque place
    score: [number, number];
    // nombre de coups joués (le navigateur anime chaque nouveau coup)
    shots: number;
    last: BillardShot | null;
};

export type BillardMove = { dir: Pos; power: number; place?: Pos; spin?: Pos; pocket?: number };

function shuffled<T>(list: T[], random: (max: number) => number): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
}

const GAP = 2 * BALL_R + 0.02;
const ROW_STEP = GAP * Math.sqrt(3) / 2;

// Rangées de billes serrées (tant par rangée), le sommet au point du fond
const rows = (counts: number[]): Pos[] => counts.flatMap((count, row) =>
    Array.from({length: count}, (_, i) => ({x: FOOT_SPOT.x + row * ROW_STEP, y: FOOT_SPOT.y + (i - (count - 1) / 2) * GAP})));

// Triangle de la 8, du sommet au fond : la 8 au centre (5e place), un coin de chaque groupe au fond
function triangleOrder(random: (max: number) => number): number[] {
    const others = shuffled([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15], random);
    const order = [...others.slice(0, 4), 8, ...others.slice(4)];
    // coins du fond : places 10 et 14
    if (groupOf(order[10]!) === groupOf(order[14]!)) {
        const swap = order.findIndex((b, i) => i < 10 && b !== 8 && groupOf(b) !== groupOf(order[14]!));
        [order[10], order[swap]] = [order[swap]!, order[10]!];
    }
    return order;
}

// Billes en jeu selon la variante
export function ballsInPlay(rules: BillardRules): number[] {
    if (rules.variant === "neuf") return [1, 2, 3, 4, 5, 6, 7, 8, 9];
    if (rules.balls === "15") return Array.from({length: 15}, (_, i) => i + 1);
    return rules.variant === "suite" ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 8, 9, 10, 11];
}

// Places de départ des billes
function rackBalls(rules: BillardRules, random: (max: number) => number): Balls {
    const balls: Balls = Array(16).fill(null);
    const list = ballsInPlay(rules);
    const put = (order: number[], spots: Pos[]) => order.forEach((b, i) => balls[b] = spots[i]!);
    // la bille du milieu : la 8 (la 9 au jeu de la 9) ; à la suite, la 1 est devant
    const suite = rules.variant === "suite";

    if (rules.variant === "neuf") {
        const rest = shuffled([2, 3, 4, 5, 6, 7, 8], random);
        put([1, ...rest.slice(0, 3), 9, ...rest.slice(3)], rows([1, 2, 3, 2, 1]));
        return balls;
    }
    const others = shuffled(list.filter(b => b !== (suite ? 1 : 8)), random);
    switch (rules.rack) {
        case "eparpillees": {
            const at = (max: number) => random(10_000) / 10_000 * max;
            for (const b of list) {
                for (let tries = 0; tries < 2000 && !balls[b]; tries++) {
                    const p = {x: KITCHEN_X + 12 + at(TABLE_W - KITCHEN_X - 22), y: 10 + at(TABLE_H - 20)};
                    if (balls.every(q => !q || (q.x - p.x) ** 2 + (q.y - p.y) ** 2 > (3 * BALL_R) ** 2)) balls[b] = p;
                }
            }
            return balls;
        }
        case "camps": {
            // une fleur de billes par camp (une au milieu, les autres autour), la dernière entre les deux
            const half = Math.floor(list.length / 2);
            const middle = suite ? half + 1 : 8;
            const flower = (y: number): Pos[] => [{x: FOOT_SPOT.x, y}, ...Array.from({length: 6}, (_, i) =>
                ({x: FOOT_SPOT.x + GAP * Math.cos(i * Math.PI / 3), y: y + GAP * Math.sin(i * Math.PI / 3)}))];
            put(list.filter(b => b < middle), flower(TABLE_H / 4));
            put(list.filter(b => b > middle), flower(TABLE_H * 3 / 4));
            balls[middle] = {...FOOT_SPOT};
            return balls;
        }
        case "ligne": {
            const step = list.length > 7 ? 8 : 16;
            const spots = list.map((_, i) => ({x: KITCHEN_X + 16 + i * step, y: TABLE_H / 2}));
            const mid = (list.length - 1) / 2;
            put(suite ? [1, ...others] : [...others.slice(0, mid), 8, ...others.slice(mid)], spots);
            return balls;
        }
        case "cercle": {
            const center = {x: TABLE_W * 0.62, y: TABLE_H / 2}, count = others.length;
            balls[suite ? 1 : 8] = center;
            others.forEach((b, i) => {
                const a = i * 2 * Math.PI / count;
                balls[b] = {x: center.x + 26 * Math.cos(a), y: center.y + 26 * Math.sin(a)};
            });
            return balls;
        }
        case "triangle":
            // 7 billes : une fleur (2, 3, 2) ; à la suite, la 1 au sommet
            if (list.length === 7) put(suite ? [1, ...others] : [...others.slice(0, 3), 8, ...others.slice(3)], suite ? rows([1, 2, 1, 2, 1]) : rows([2, 3, 2]));
            else put(suite ? [1, ...others] : triangleOrder(random), rows([1, 2, 3, 4, 5]));
            return balls;
    }
}

export function billardStart(round: number, random: (max: number) => number, settings: BillardRules = defaultSettings("billard")): BillardState {
    const {variant, eight, early, balls: count, rack, foul, aim, spin} = settings;
    const rules: BillardRules = {variant, eight, early, balls: count, rack, foul, aim, spin};
    const balls = rackBalls(rules, random);
    balls[0] = {x: KITCHEN_X - 10, y: TABLE_H / 2};
    return {
        rules, balls, turn: round % 2 === 0 ? 0 : 1, groups: null, ballInHand: true, kitchen: true, breakShot: true,
        winner: null, eightPocket: [null, null], extra: false, score: [0, 0], shots: 0, last: null,
    };
}

export const billardOver = (s: BillardState) => s.winner !== null;

// Billes de `group` encore sur la table
export const remaining = (balls: Balls, group: BillardGroup) => GROUP_BALLS[group].filter(b => balls[b] !== null);

// La place joue la 8 : son groupe est fini
export const onEight = (s: BillardState, seat: number) => s.rules.variant === "huit" && s.groups !== null && remaining(s.balls, s.groups[seat]!).length === 0;

// La plus petite bille encore sur la table (jeu de la 9, à la suite)
export const lowest = (balls: Balls) => balls.findIndex((b, i) => i > 0 && b !== null);

// Poche en face, de l'autre côté du centre de la table
export const oppositePocket = (pocket: number) =>
    POCKETS.findIndex(p => Math.abs(p.x - (TABLE_W - POCKETS[pocket]!.x)) < 1 && Math.abs(p.y - (TABLE_H - POCKETS[pocket]!.y)) < 1);

// La 8 doit être annoncée dans une poche avant ce coup
export const mustCall = (s: BillardState, seat: number) => s.rules.variant === "huit" && s.rules.eight === "annoncee" && onEight(s, seat);

// Billes que la place doit toucher en premier
export function targets(s: BillardState, seat: number): number[] {
    if (s.rules.variant !== "huit") return [lowest(s.balls)].filter(b => b > 0);
    if (onEight(s, seat)) return [8];
    const alive = s.balls.flatMap((b, i) => b && i !== 0 ? [i] : []);
    return s.groups ? alive.filter(b => groupOf(b) === s.groups![seat]) : alive.filter(b => b !== 8);
}

// La blanche peut être posée là : sur le tapis, sans toucher une bille, derrière la ligne pour la casse
export function canPlaceCue(balls: Balls, p: Pos, kitchen: boolean): boolean {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    if (p.x < BALL_R || p.x > TABLE_W - BALL_R || p.y < BALL_R || p.y > TABLE_H - BALL_R) return false;
    if (kitchen && p.x > KITCHEN_X) return false;
    const D = 2 * BALL_R;
    return balls.every((b, i) => i === 0 || !b || (b.x - p.x) * (b.x - p.x) + (b.y - p.y) * (b.y - p.y) >= D * D);
}

// La bille `ball` revient sur le point du fond (ou juste derrière s'il est pris, sinon devant)
function respot(balls: Balls, ball: number): Balls {
    const next = [...balls];
    const xs = [...Array.from({length: Math.floor((TABLE_W - BALL_R - FOOT_SPOT.x) * 2)}, (_, i) => FOOT_SPOT.x + i / 2),
        ...Array.from({length: Math.floor((FOOT_SPOT.x - BALL_R) * 2)}, (_, i) => FOOT_SPOT.x - i / 2)];
    for (const x of xs) {
        const p = {x, y: FOOT_SPOT.y};
        if (canPlaceCue(next, p, false) && !(next[0] && (next[0].x - p.x) ** 2 + (next[0].y - p.y) ** 2 < (2 * BALL_R) ** 2)) {
            next[ball] = p;
            return next;
        }
    }
    next[ball] = {...FOOT_SPOT};
    return next;
}

function readMove(move: unknown): BillardMove | null {
    if (typeof move !== "object" || move === null) return null;
    const m = move as Record<string, unknown>;
    const pos = (v: unknown): Pos | null => {
        if (typeof v !== "object" || v === null) return null;
        const {x, y} = v as Record<string, unknown>;
        return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y) ? {x, y} : null;
    };
    const dir = pos(m.dir);
    if (!dir || typeof m.power !== "number" || !Number.isFinite(m.power)) return null;
    const place = m.place === undefined ? undefined : pos(m.place);
    if (place === null) return null;
    const spin = m.spin === undefined ? undefined : pos(m.spin);
    // l'effet : un point de la blanche (un peu de marge pour les arrondis)
    if (spin === null || (spin && spin.x * spin.x + spin.y * spin.y > 1.0001)) return null;
    const {pocket} = m;
    if (pocket !== undefined && !(typeof pocket === "number" && Number.isInteger(pocket) && pocket >= 0 && pocket < POCKETS.length)) return null;
    return {dir, power: m.power, ...(pocket === undefined ? {} : {pocket: pocket as number}), ...(place ? {place} : {}), ...(spin && (spin.x !== 0 || spin.y !== 0) ? {spin} : {})};
}

export function billardPlay(s: BillardState, seat: number, move: unknown): BillardState | null {
    if (billardOver(s) || seat !== s.turn) return null;
    const m = readMove(move);
    if (!m) return null;
    const length = Math.sqrt(m.dir.x * m.dir.x + m.dir.y * m.dir.y);
    if (!(length > 1e-9) || m.power < MIN_POWER || m.power > 1) return null;
    const dir = {x: m.dir.x / length, y: m.dir.y / length};

    const from = [...s.balls];
    if (s.ballInHand) {
        const place = m.place ?? s.balls[0];
        if (!place || !canPlaceCue(s.balls, place, s.kitchen)) return null;
        from[0] = {x: place.x, y: place.y};
    } else if (m.place) return null;
    if (!from[0]) return null;

    // poche à annoncer pour la 8 : sans elle, le coup est refusé
    if (mustCall(s, seat) && m.pocket === undefined) return null;

    const spin = s.rules.spin === "non" ? undefined : m.spin;
    const speed = m.power * MAX_SPEED;
    const shot = simulate(from, dir, speed, 0, spin);
    const objects = shot.pocketed.filter(b => b !== 0);
    const allowed = targets(s, seat);

    let foul: BillardFoul | null = null;
    if (shot.pocketed.includes(0)) foul = "scratch";
    else if (shot.firstHit === null) foul = "no-hit";
    else if (!allowed.includes(shot.firstHit)) foul = "wrong-first";
    else if (!shot.rail && objects.length === 0) foul = "no-rail";

    const me = seat as 0 | 1, other = (1 - seat) as 0 | 1;
    const last: BillardShot = {seat: me, from, dir, speed, ...(spin ? {spin} : {}), pocketed: shot.pocketed, foul, steps: shot.steps};
    const base: BillardState = {...s, balls: shot.balls, ballInHand: false, kitchen: false, breakShot: false, shots: s.shots + 1, last};

    if (s.rules.variant === "neuf") {
        if (objects.includes(9)) {
            if (!foul) return {...base, winner: me};
            base.balls = respot(base.balls, 9);
        }
        return pass(base, objects.length > 0, foul);
    }
    if (s.rules.variant === "suite") {
        // la suite rentrée d'un coup : la plus petite, puis la suivante…
        const counted: number[] = [];
        if (!foul) {
            for (const b of s.balls.flatMap((p, i) => p && i !== 0 ? [i] : [])) {
                if (!objects.includes(b)) break;
                counted.push(b);
            }
        }
        for (const b of objects) if (!counted.includes(b)) base.balls = respot(base.balls, b);
        base.score = [...s.score];
        base.score[me] += counted.length;
        if (base.score[me] > ballsInPlay(s.rules).length / 2) return {...base, winner: me};
        return pass(base, counted.length > 0, foul);
    }

    // jeu de la 8
    if (objects.includes(8)) {
        if (!s.breakShot) return {...base, winner: onEight(s, seat) && !foul && eightCounts(s, me, m.pocket, shot) ? me : other};
        if (s.rules.early === "gagne" && !foul) return {...base, winner: me};
        if (s.rules.early === "perd") return {...base, winner: other};
        base.balls = respot(base.balls, 8);
    }

    const first = objects.find(b => b !== 8);
    if (!s.groups && !s.breakShot && !foul && first !== undefined) {
        const g = groupOf(first)!;
        const g2: BillardGroup = g === "red" ? "yellow" : "red";
        base.groups = seat === 0 ? [g, g2] : [g2, g];
    }
    // poche opposée : en face de celle où est tombée la dernière bille du groupe
    if (base.groups) {
        base.eightPocket = base.groups.map((group, i) => {
            if (s.eightPocket[i] !== null || remaining(base.balls, group).length > 0) return s.eightPocket[i] ?? null;
            const lastBall = objects.filter(b => groupOf(b) === group).at(-1);
            return lastBall === undefined ? null : oppositePocket(shot.pockets[lastBall]!);
        }) as [number | null, number | null];
    }
    const myGroup = base.groups?.[seat] ?? null;
    return pass(base, myGroup ? objects.some(b => groupOf(b) === myGroup) : objects.some(b => b !== 8), foul);
}

// La 8 vient de tomber sans faute, groupe fini : a-t-elle respecté le réglage ?
function eightCounts(s: BillardState, seat: 0 | 1, called: number | undefined, shot: ShotResult): boolean {
    switch (s.rules.eight) {
        case "annoncee":
            return shot.pockets[8] === called;
        case "opposee":
            return s.eightPocket[seat] === null || shot.pockets[8] === s.eightPocket[seat];
        case "bande1":
            return shot.rails[8]! >= 1;
        case "bande2":
            return shot.rails[8]! >= 2;
        default:
            return true;
    }
}

// À qui le tour après ce coup : `scored` (bille qui compte) sans faute fait rejouer ; après une faute, selon le réglage
function pass(next: BillardState, scored: boolean, foul: BillardFoul | null): BillardState {
    const me = next.last!.seat, other = (1 - me) as 0 | 1;
    if (foul) {
        const line = next.rules.foul === "ligne" || (next.rules.foul === "deux" && next.balls[0] === null);
        const hand = next.rules.foul !== "deux" || next.balls[0] === null;
        return {...next, turn: other, ballInHand: hand, kitchen: line, extra: next.rules.foul === "deux"};
    }
    if (scored) return {...next, turn: me};
    // « deux coups » : le premier coup manqué ne rend pas la main
    return next.extra ? {...next, turn: me, extra: false} : {...next, turn: other};
}

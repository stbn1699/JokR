import {BALL_R, type Balls, MAX_SPEED, type Pos, simulate, TABLE_H, TABLE_W} from "./billardPhysics.js";

/*
 * Billard américain, jeu de la 8 (onglet Multijoueur), deux joueurs.
 * - 15 billes en triangle (la 8 au centre, une pleine et une rayée aux coins du fond), la blanche « en main » derrière
 *   la ligne de casse pour la casse ; qui casse change à chaque partie.
 * - Table ouverte jusqu'à ce qu'un joueur rentre une bille après la casse : il prend son groupe (pleines 1 à 7 ou
 *   rayées 9 à 15), l'autre prend le second.
 * - On rejoue tant qu'on rentre une bille de son groupe (table ouverte : n'importe laquelle sauf la 8) sans faute.
 * - Fautes : blanche tombée, aucune bille touchée, première bille touchée pas de son groupe (la 8 quand on joue la 8 ;
 *   pas la 8 sur table ouverte), aucune bille rentrée ni bande touchée après le contact. Après une faute, l'adversaire
 *   a la blanche en main n'importe où.
 * - La 8 : rentrée une fois son groupe fini et sans faute, on gagne ; rentrée trop tôt ou avec une faute, on perd.
 *   Rentrée à la casse, elle est replacée.
 * - Simplifications : pas d'annonce de poche, pas de casse « en règle » imposée.
 * Un coup : { dir: {x, y}, power (0 à 1), place?: {x, y}, spin?: {x, y} } (place : la blanche, quand on l'a en
 * main ; spin : l'effet, point frappé sur la blanche dans le disque de rayon 1, voir billardPhysics.ts).
 * Fonctions pures, le hasard du triangle passe par `random`.
 */

export type BillardGroup = "solids" | "stripes";
export type BillardFoul = "scratch" | "no-hit" | "wrong-first" | "no-rail";

export const groupOf = (ball: number): BillardGroup | null => ball >= 1 && ball <= 7 ? "solids" : ball >= 9 && ball <= 15 ? "stripes" : null;
export const GROUP_BALLS: Record<BillardGroup, number[]> = {solids: [1, 2, 3, 4, 5, 6, 7], stripes: [9, 10, 11, 12, 13, 14, 15]};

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

export type BillardState = {
    balls: Balls;
    turn: 0 | 1;
    // groupe de chaque place (null : table ouverte)
    groups: [BillardGroup, BillardGroup] | null;
    // blanche en main (à placer avant de jouer) ; derrière la ligne de casse pour la casse
    ballInHand: boolean;
    kitchen: boolean;
    breakShot: boolean;
    winner: 0 | 1 | null;
    // nombre de coups joués (le navigateur anime chaque nouveau coup)
    shots: number;
    last: BillardShot | null;
};

export type BillardMove = { dir: Pos; power: number; place?: Pos; spin?: Pos };

export function billardStart(round: number, random: (max: number) => number): BillardState {
    // ordre du triangle, du sommet au fond : la 8 au centre (5e place), un coin de chaque groupe au fond
    const others = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
    for (let i = others.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [others[i], others[j]] = [others[j]!, others[i]!];
    }
    const order = [...others.slice(0, 4), 8, ...others.slice(4)];
    // coins du fond : places 10 et 14
    if (groupOf(order[10]!) === groupOf(order[14]!)) {
        const swap = order.findIndex((b, i) => i < 10 && b !== 8 && groupOf(b) !== groupOf(order[14]!));
        [order[10], order[swap]] = [order[swap]!, order[10]!];
    }
    const balls: Balls = Array(16).fill(null);
    const gap = 2 * BALL_R + 0.02;
    const rowStep = gap * Math.sqrt(3) / 2;
    let k = 0;
    for (let row = 0; row < 5; row++) {
        for (let i = 0; i <= row; i++) {
            balls[order[k++]!] = {x: FOOT_SPOT.x + row * rowStep, y: FOOT_SPOT.y + (i - row / 2) * gap};
        }
    }
    balls[0] = {x: KITCHEN_X - 10, y: TABLE_H / 2};
    return {
        balls, turn: round % 2 === 0 ? 0 : 1, groups: null, ballInHand: true, kitchen: true, breakShot: true,
        winner: null, shots: 0, last: null,
    };
}

export const billardOver = (s: BillardState) => s.winner !== null;

// Billes de `group` encore sur la table
export const remaining = (balls: Balls, group: BillardGroup) => GROUP_BALLS[group].filter(b => balls[b] !== null);

// La place joue la 8 : son groupe est fini
export const onEight = (s: BillardState, seat: number) => s.groups !== null && remaining(s.balls, s.groups[seat]!).length === 0;

// Billes que la place doit toucher en premier
export function targets(s: BillardState, seat: number): number[] {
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

// La 8 rentrée à la casse revient sur le point du fond (ou juste derrière s'il est pris)
function respotEight(balls: Balls): Balls {
    const next = [...balls];
    for (let x = FOOT_SPOT.x; x < TABLE_W - BALL_R; x += 0.5) {
        const p = {x, y: FOOT_SPOT.y};
        if (canPlaceCue(next.map((b, i) => i === 0 ? null : b), p, false)) {
            next[8] = p;
            return next;
        }
    }
    next[8] = {...FOOT_SPOT};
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
    return {dir, power: m.power, ...(place ? {place} : {}), ...(spin && (spin.x !== 0 || spin.y !== 0) ? {spin} : {})};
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

    const speed = m.power * MAX_SPEED;
    const shot = simulate(from, dir, speed, 0, m.spin);
    const mine = s.groups?.[seat] ?? null;
    const eightTime = onEight(s, seat);
    const objects = shot.pocketed.filter(b => b !== 0);

    let foul: BillardFoul | null = null;
    if (shot.pocketed.includes(0)) foul = "scratch";
    else if (shot.firstHit === null) foul = "no-hit";
    else if (eightTime ? shot.firstHit !== 8 : mine ? groupOf(shot.firstHit) !== mine : shot.firstHit === 8) foul = "wrong-first";
    else if (!shot.rail && objects.length === 0) foul = "no-rail";

    const last: BillardShot = {seat: seat as 0 | 1, from, dir, speed, ...(m.spin ? {spin: m.spin} : {}), pocketed: shot.pocketed, foul, steps: shot.steps};
    const other = (1 - seat) as 0 | 1;
    let balls = shot.balls;

    if (objects.includes(8)) {
        if (!s.breakShot) {
            return {...s, balls, winner: eightTime && !foul ? seat as 0 | 1 : other, shots: s.shots + 1, last, ballInHand: false, kitchen: false};
        }
        balls = respotEight(balls);
    }

    let groups = s.groups;
    const first = objects.find(b => b !== 8);
    if (!groups && !s.breakShot && !foul && first !== undefined) {
        const g = groupOf(first)!;
        const g2: BillardGroup = g === "solids" ? "stripes" : "solids";
        groups = seat === 0 ? [g, g2] : [g2, g];
    }
    const myGroup = groups?.[seat] ?? null;
    const again = !foul && (myGroup ? objects.some(b => groupOf(b) === myGroup) : objects.some(b => b !== 8));

    return {
        balls, turn: again ? seat as 0 | 1 : other, groups, ballInHand: foul !== null, kitchen: false, breakShot: false,
        winner: null, shots: s.shots + 1, last,
    };
}

import {billardPlay, type BillardMove, type BillardState, canPlaceCue, FOOT_SPOT, KITCHEN_X, mustCall, onEight, targets} from "../billard.js";
import {BALL_R, type Balls, POCKETS, type Pos, RAIL_E, RAIL_SLIDE, TABLE_H, TABLE_W} from "../billardPhysics.js";
import {blunder, type Random} from "./levels.js";

/*
 * Robot du billard.
 * - Il cherche les coups directs : pour chaque bille à jouer et chaque poche, la « bille fantôme » (où la blanche doit
 *   toucher la bille pour l'envoyer dans la poche), avec le chemin libre et un angle de coupe raisonnable.
 * - Les meilleurs coups (de plus en plus nombreux selon le niveau) sont joués pour de vrai dans le moteur, à plusieurs
 *   puissances : il garde celui qui rentre une bille sans faute, et l'Expert regarde aussi s'il aura un coup après.
 * - Puis il « rate » plus ou moins : erreur de visée et de puissance selon le niveau (le Débutant tremble beaucoup).
 * - Rien de jouable : il touche doucement la bille la plus proche (pour éviter la faute).
 * - La 8 après une ou deux bandes : il vise l'image de la poche dans les bandes (comme dans un miroir), et ne garde un
 *   coup que si le moteur le fait gagner ; sinon il la touche sans la rentrer.
 * - Blanche en main : il la place derrière la bille fantôme du coup le plus facile.
 */

// erreur de visée (degrés, à peu près l'écart type) et de puissance, par niveau
const AIM_ERROR = [3.2, 1.6, 0.75, 0.32, 0.14];
const POWER_ERROR = [0.25, 0.15, 0.08, 0.04, 0.02];
// coups essayés dans le moteur, et puissances
const TRIED = [2, 4, 8, 14, 20];
const POWERS = [[0.3], [0.22, 0.4], [0.16, 0.28, 0.45], [0.14, 0.22, 0.34, 0.55], [0.12, 0.18, 0.26, 0.38, 0.6]];

// puissances essayées pour rentrer la 8 par les bandes
const BANK_POWERS = [0.3, 0.42, 0.55, 0.7];

type Candidate = { ball: number; pocket: number; cue: Pos; dir: Pos; ease: number; place?: Pos | undefined };

// Où envoyer la bille : au coin, le trou ; au milieu, le centre de l'entrée (le trou est loin derrière les mâchoires).
// `side` : poche du milieu, qu'une bille ne prend pas en arrivant trop à plat le long de la bande.
type Aim = Pos & { side: boolean; pocket: number };
const AIMS: Aim[] = POCKETS.map((p, pocket) => p.x > 0 && p.x < TABLE_W ? {x: p.x, y: p.y < 0 ? 0 : TABLE_H, side: true, pocket} : {x: p.x, y: p.y, side: false, pocket});
// au milieu : la bille doit arriver au moins à ~30° de la bande
const SIDE_MIN_ANGLE = 0.5;

const sub = (a: Pos, b: Pos): Pos => ({x: a.x - b.x, y: a.y - b.y});
const len = (v: Pos) => Math.sqrt(v.x * v.x + v.y * v.y);
const unit = (v: Pos): Pos => {
    const l = len(v);
    return {x: v.x / l, y: v.y / l};
};

// Aucune bille (sauf `skip`) ne gêne le passage d'une bille de `a` à `b`
function clear(balls: Balls, a: Pos, b: Pos, skip: number[]): boolean {
    const d = sub(b, a), l = len(d);
    if (l === 0) return true;
    const u = {x: d.x / l, y: d.y / l};
    return balls.every((p, i) => {
        if (!p || skip.includes(i)) return true;
        const o = sub(p, a);
        const t = o.x * u.x + o.y * u.y;
        if (t <= 0 || t >= l) return true;
        const off = Math.abs(o.x * u.y - o.y * u.x);
        return off >= 2 * BALL_R;
    });
}

// Images des poches dans les bandes : viser l'image envoie la bille dans la poche après `count` bandes. Le rebond est
// amorti (RAIL_E, RAIL_SLIDE), il repart plus à plat : l'image est d'autant plus loin derrière la bande.
function mirrored(count: number): Aim[] {
    const k = RAIL_SLIDE / RAIL_E;
    const beyond = (v: number, rail: number) => rail - (v - rail) * k;
    const flip = (list: Aim[]) => list.flatMap(p => [
        {...p, x: beyond(p.x, BALL_R)}, {...p, x: beyond(p.x, TABLE_W - BALL_R)},
        {...p, y: beyond(p.y, BALL_R)}, {...p, y: beyond(p.y, TABLE_H - BALL_R)},
    ]);
    // les milieux sont trop étroits de biais : les coins seulement
    const once = flip(AIMS.filter(p => !p.side));
    return (count === 1 ? once : flip(once)).filter(p => p.x < -10 || p.x > TABLE_W + 10 || p.y < -10 || p.y > TABLE_H + 10);
}

// La 8 à jouer après des bandes : leur nombre (0 : coup direct)
const banksNeeded = (s: BillardState, seat: number) => !onEight(s, seat) ? 0 : s.rules.eight === "bande1" ? 1 : s.rules.eight === "bande2" ? 2 : 0;

// Coups directs vers une poche, du plus facile au plus dur ; `inHand` : la blanche est à placer
function candidates(s: BillardState, seat: number, inHand: boolean): Candidate[] {
    const list: Candidate[] = [];
    const banks = banksNeeded(s, seat);
    // poche opposée : une seule possible
    const only = onEight(s, seat) && s.rules.eight === "opposee" ? s.eightPocket[seat as 0 | 1] : null;
    const aims = banks > 0 ? mirrored(banks) : only === null ? AIMS : AIMS.filter(p => p.pocket === only);
    for (const ball of targets(s, seat)) {
        const target = s.balls[ball]!;
        for (const pocket of aims) {
            const toPocket = sub(pocket, target);
            const u = unit(toPocket);
            if (pocket.side && Math.abs(u.y) < SIDE_MIN_ANGLE) continue;
            const ghost = {x: target.x - u.x * 2 * BALL_R, y: target.y - u.y * 2 * BALL_R};
            if (banks === 0 && !clear(s.balls, target, pocket, [0, ball])) continue;
            const options: { cue: Pos; place?: Pos | undefined }[] = [];
            if (inHand) {
                for (const back of [16, 28, 10]) {
                    const p = {x: ghost.x - u.x * back, y: ghost.y - u.y * back};
                    if (canPlaceCue(s.balls, p, s.kitchen)) {
                        options.push({cue: p, place: p});
                        break;
                    }
                }
            } else if (s.balls[0]) options.push({cue: s.balls[0]});
            for (const {cue, place} of options) {
                const toGhost = sub(ghost, cue);
                if (len(toGhost) < 0.5) continue;
                const dir = unit(toGhost);
                // angle de coupe : 1 tout droit, 0 à 90°
                const cut = dir.x * u.x + dir.y * u.y;
                if (cut < 0.25 || !clear(s.balls, cue, ghost, [0, ball])) continue;
                // plus c'est droit, court et près de la poche, plus c'est facile
                const ease = cut * 2 - len(toGhost) / TABLE_W - len(toPocket) / TABLE_W;
                list.push({ball, pocket: pocket.pocket, cue, dir, ease, ...(place ? {place} : {})});
            }
        }
    }
    return list.sort((a, b) => b.ease - a.ease);
}

// Note d'un coup joué dans le moteur, pour la place `seat`
function rate(next: BillardState, seat: number, level: number): number {
    if (next.winner !== null) return next.winner === seat ? 1000 : -1000;
    if (next.last?.foul) return -60;
    if (next.turn !== seat) return 0;
    let score = 50;
    // l'Expert prépare la suite : un coup facile au tour suivant
    if (level >= 5) {
        const after = candidates(next, seat, next.ballInHand);
        score += after.length ? 10 + 10 * Math.max(0, after[0]!.ease) : -10;
    }
    return score;
}

const real = (random: Random) => random(1_000_000) / 1_000_000;

// Bruit à peu près gaussien centré sur 0 (écart type ≈ 1)
const noise = (random: Random) => (real(random) + real(random) + real(random) - 1.5) * 2;

function rotate(dir: Pos, degrees: number): Pos {
    const a = degrees * Math.PI / 180;
    const c = Math.cos(a), si = Math.sin(a);
    return {x: dir.x * c - dir.y * si, y: dir.x * si + dir.y * c};
}

// Une place libre pour la blanche (la casse : derrière la ligne)
function anyPlace(s: BillardState, random: Random): Pos {
    const preferred = s.kitchen ? {x: KITCHEN_X - 10, y: TABLE_H / 2} : s.balls[0];
    if (preferred && canPlaceCue(s.balls, preferred, s.kitchen)) return preferred;
    for (let i = 0; i < 500; i++) {
        const p = {x: BALL_R + real(random) * ((s.kitchen ? KITCHEN_X : TABLE_W) - 2 * BALL_R), y: BALL_R + real(random) * (TABLE_H - 2 * BALL_R)};
        if (canPlaceCue(s.balls, p, s.kitchen)) return p;
    }
    return {x: BALL_R, y: BALL_R};
}

function withError(move: BillardMove, level: number, random: Random): BillardMove {
    const power = Math.min(1, Math.max(0.05, move.power * (1 + noise(random) * POWER_ERROR[level - 1]!)));
    return {...move, dir: rotate(move.dir, noise(random) * AIM_ERROR[level - 1]!), power};
}

export function billardBot(s: BillardState, level: number, random: Random): BillardMove {
    const seat = s.turn;

    // Casse : plein fouet dans le sommet du triangle (les autres dispositions : la bille à jouer)
    if (s.breakShot) {
        const front = targets(s, seat).map(b => s.balls[b]!).sort((a, b) => a.x - b.x)[0] ?? FOOT_SPOT;
        const goal = s.rules.variant === "huit" && s.rules.rack === "triangle" ? FOOT_SPOT : front;
        const place = {x: KITCHEN_X - 10, y: TABLE_H / 2 + noise(random) * 4};
        const cue = canPlaceCue(s.balls, place, true) ? place : anyPlace(s, random);
        return withError({dir: unit(sub(goal, cue)), power: level >= 3 ? 1 : 0.85, place: cue}, level, random);
    }

    const banks = banksNeeded(s, seat);
    const call = mustCall(s, seat);
    const list = candidates(s, seat, s.ballInHand);
    if (list.length > 0 && !(level <= 2 && blunder(level, random))) {
        let best: BillardMove | null = null, bestScore = -Infinity;
        for (const c of list.slice(0, TRIED[level - 1])) {
            // par les bandes, il faut plus de vitesse
            for (const power of banks ? BANK_POWERS : POWERS[level - 1]!) {
                const move: BillardMove = {dir: c.dir, power, ...(c.place ? {place: c.place} : {}), ...(call ? {pocket: c.pocket} : {})};
                const next = billardPlay(s, seat, move);
                if (!next) continue;
                const score = rate(next, seat, level) + c.ease;
                if (score > bestScore) {
                    best = move;
                    bestScore = score;
                }
            }
        }
        // rien qui rentre la 8 par les bandes : mieux vaut la toucher sans risque
        if (best && !(banks && bestScore < 900)) return withError(best, level, random);
    }

    // Rien de franc : toucher doucement la bille à jouer la plus proche
    const place = s.ballInHand ? anyPlace(s, random) : undefined;
    const cue = place ?? s.balls[0]!;
    const aims = targets(s, seat).map(b => s.balls[b]!).sort((a, b) => len(sub(a, cue)) - len(sub(b, cue)));
    const goal = aims.find(p => clear(s.balls, cue, p, [0, s.balls.indexOf(p)])) ?? aims[0];
    const dir = goal ? unit(sub(goal, cue)) : {x: 1, y: 0};
    const power = 0.2;
    return withError({dir, power, ...(place ? {place} : {}), ...(call ? {pocket: 0} : {})}, level, random);
}

/*
 * Physique du foot de palets (onglet Multijoueur), partagée par le serveur et le navigateur.
 * - Terrain vu de dessus, de (0, 0) à (PITCH_L, PITCH_W), la longueur selon x. La place 0 défend le but de gauche (x = 0),
 *   la place 1 celui de droite. Des murs tout autour : rien ne sort, tout rebondit. Chaque but est un trou dans le mur,
 *   avec un filet derrière (NET_D de profondeur) où les palets peuvent entrer aussi.
 * - Pièces par numéro : 0 le ballon, 1 à 6 les palets de la place 0, 7 à 12 ceux de la place 1 ; le premier de chaque
 *   équipe (1 et 7) est le gardien, plus gros et plus lourd. Le ballon est plus léger et glisse un peu plus longtemps.
 * - Simulation à pas fixe : frottement constant, chocs entre pièces selon leur masse, rebond amorti sur les murs. But dès
 *   que tout le ballon a passé la ligne ; il finit dans le filet et le tir s'arrête peu après.
 * - Passe : dès que le ballon touche un deuxième palet de l'équipe du tireur, il s'y colle. Les deux s'arrêtent net et plus
 *   rien ne les bouge ; une fois les autres palets arrêtés, celui qui a reçu tourne autour du ballon pour se placer
 *   derrière lui, face au but adverse (ou au plus près, s'il n'y a pas la place).
 * - Déterministe d'un navigateur à l'autre, comme le billard (voir billardPhysics.ts) : uniquement + − × ÷ et Math.sqrt.
 */

export const PITCH_L = 168;
export const PITCH_W = 100;
export const DISC_R = 5.5;
export const KEEPER_R = 6.5;
export const FOOT_BALL_R = 3.2;
// but : ouverture (centrée) et profondeur du filet
export const GOAL_W = 40;
export const NET_D = 10;
export const GOAL_TOP = (PITCH_W - GOAL_W) / 2;
export const GOAL_BOTTOM = GOAL_TOP + GOAL_W;
// vitesse d'un tir à pleine puissance (unités par seconde)
export const FOOT_MAX_SPEED = 230;
export const FOOT_DT = 1 / 480;
// ralentissement (unités par seconde²)
const DISC_DECEL = 95;
const BALL_DECEL = 80;
// part de la vitesse gardée : entre pièces, contre un mur, dans le filet
const PIECE_E = 0.85;
const WALL_E = 0.7;
const NET_E = 0.2;
const STOP_SPEED = 0.8;
// un but : le tir dure encore ce nombre d'étapes, le temps que le ballon remue le filet
const AFTER_GOAL_STEPS = 260;
// palet qui se replace après une passe : écart laissé avec le ballon, et angle parcouru à chaque étape (1°)
const CATCH_GAP = 0.15;
const TURN_COS = 0.9998476951563913;
const TURN_SIN = 0.01745240643728351;
// au plus 20 s (ne devrait jamais arriver : tout s'arrête en quelques secondes)
const MAX_STEPS = 20 * 480;

export type Point = { x: number; y: number };
export type Pieces = Point[];

export const PIECES = 13;
export const TEAM = 6;
export const keeperOf = (seat: number) => 1 + seat * TEAM;
export const discsOf = (seat: number) => Array.from({length: TEAM}, (_, i) => 1 + seat * TEAM + i);
// équipe d'une pièce, null : le ballon
export const teamOf = (piece: number): 0 | 1 | null => piece === 0 ? null : piece <= TEAM ? 0 : 1;
export const radiusOf = (piece: number) => piece === 0 ? FOOT_BALL_R : piece === 1 || piece === 7 ? KEEPER_R : DISC_R;
const massOf = (piece: number) => piece === 0 ? 0.45 : piece === 1 || piece === 7 ? 1.5 : 1;

const RADIUS = Array.from({length: PIECES}, (_, i) => radiusOf(i));
const MASS = Array.from({length: PIECES}, (_, i) => massOf(i));

// Murs et côtés des filets [ax, ay, bx, by]
type Segment = [number, number, number, number];
const WALLS: Segment[] = [
    [0, 0, PITCH_L, 0], [0, PITCH_W, PITCH_L, PITCH_W],
    ...([[0, -NET_D], [PITCH_L, PITCH_L + NET_D]] as const).flatMap(([line, back]): Segment[] => [
        [line, 0, line, GOAL_TOP], [line, GOAL_BOTTOM, line, PITCH_W],
        [line, GOAL_TOP, back, GOAL_TOP], [line, GOAL_BOTTOM, back, GOAL_BOTTOM], [back, GOAL_TOP, back, GOAL_BOTTOM],
    ]),
];

// Bruit d'un tir, pour l'animation : ballon frappé, palets qui se cognent, mur touché ou but
export type FootNoise = { kind: "kick" | "clash" | "wall" | "goal"; step: number; speed: number };

export type FootResult = {
    pieces: Pieces;
    // palets touchés par le ballon, chacun une fois, dans l'ordre
    touched: number[];
    // place qui marque (null : pas de but), et l'étape où le ballon a passé la ligne
    goal: 0 | 1 | null;
    goalStep: number;
    // palet qui a reçu la passe (null : pas de passe)
    pass: number | null;
    steps: number;
    // positions toutes les `frameEvery` étapes (animation), la dernière comprise
    frames: Pieces[];
    // bruits du tir, dans l'ordre (seulement si `frameEvery` > 0)
    noises: FootNoise[];
};

const rotate = (p: Point, cos: number, sin: number): Point => ({x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos});

// Où se met le palet `piece` après avoir reçu le ballon : direction ballon → palet, à l'opposé du but adverse si la place
// est libre, sinon l'angle libre le plus proche (null : aucune place, il ne bouge pas)
function behindBall(pieces: Pieces, piece: number): Point | null {
    const ball = pieces[0]!, r = radiusOf(piece), reach = r + FOOT_BALL_R + CATCH_GAP;
    const gx = ball.x - (piece <= TEAM ? PITCH_L : 0), gy = ball.y - PITCH_W / 2, l = Math.sqrt(gx * gx + gy * gy);
    const free = (d: Point) => {
        const x = ball.x + d.x * reach, y = ball.y + d.y * reach;
        // devant un but, il peut entrer dans le filet
        const room = y >= GOAL_TOP + r && y <= GOAL_BOTTOM - r ? NET_D : 0;
        return x >= r - room && x <= PITCH_L - r + room && y >= r && y <= PITCH_W - r
            && pieces.every((p, i) => i === 0 || i === piece
                || (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) >= (r + radiusOf(i)) * (r + radiusOf(i)));
    };
    let left = {x: gx / l, y: gy / l}, right = left;
    for (let degrees = 0; degrees <= 180; degrees++) {
        if (free(left)) return left;
        if (free(right)) return right;
        left = rotate(left, TURN_COS, TURN_SIN);
        right = rotate(right, TURN_COS, -TURN_SIN);
    }
    return null;
}

/** Tir : le palet `piece` part dans la direction `dir` (longueur 1) à la vitesse `speed`. */
export function simulateFoot(start: Pieces, piece: number, dir: Point, speed: number, frameEvery = 0): FootResult {
    const n = start.length;
    const px = start.map(p => p.x), py = start.map(p => p.y);
    const vx: number[] = Array(n).fill(0), vy: number[] = Array(n).fill(0);
    vx[piece] = dir.x * speed;
    vy[piece] = dir.y * speed;
    const touched: number[] = [];
    let goal: 0 | 1 | null = null, goalStep = 0;
    // palet auquel le ballon s'est collé ; lui et le ballon ne bougent plus
    let pass: number | null = null;
    const held = (i: number) => pass !== null && (i === 0 || i === pass);
    const frames: Pieces[] = [];
    const noises: FootNoise[] = [];
    const snapshot = (): Pieces => px.map((x, i) => ({x, y: py[i]!}));
    if (frameEvery > 0) frames.push(snapshot());

    let step = 0;
    const noise = (kind: FootNoise["kind"], at: number) => {
        if (frameEvery > 0) noises.push({kind, step, speed: at});
    };
    for (; step < MAX_STEPS; step++) {
        let moving = false;
        // déplacement et frottement
        for (let i = 0; i < n; i++) {
            const s2 = vx[i]! * vx[i]! + vy[i]! * vy[i]!;
            if (s2 === 0) continue;
            px[i] = px[i]! + vx[i]! * FOOT_DT;
            py[i] = py[i]! + vy[i]! * FOOT_DT;
            const s = Math.sqrt(s2);
            const next = s - (i === 0 ? BALL_DECEL : DISC_DECEL) * FOOT_DT;
            if (next <= STOP_SPEED) {
                vx[i] = 0;
                vy[i] = 0;
            } else {
                vx[i] = vx[i]! * next / s;
                vy[i] = vy[i]! * next / s;
                moving = true;
            }
        }
        // chocs entre pièces
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                const dx = px[j]! - px[i]!, dy = py[j]! - py[i]!;
                const D = RADIUS[i]! + RADIUS[j]!;
                const d2 = dx * dx + dy * dy;
                if (d2 >= D * D || d2 === 0) continue;
                const d = Math.sqrt(d2);
                const nx = dx / d, ny = dy / d;
                // part du choc prise par chacune : la plus légère cède le plus, le ballon reçu et son palet pas du tout
                const hi = held(i), hj = held(j);
                if (hi && hj) continue;
                const total = MASS[i]! + MASS[j]!;
                const wi = hi ? 0 : hj ? 1 : MASS[j]! / total, wj = 1 - wi;
                let caught = false;
                const approach = (vx[i]! - vx[j]!) * nx + (vy[i]! - vy[j]!) * ny;
                if (approach > 0) {
                    const impulse = approach * (1 + PIECE_E);
                    vx[i] = vx[i]! - impulse * wi * nx;
                    vy[i] = vy[i]! - impulse * wi * ny;
                    vx[j] = vx[j]! + impulse * wj * nx;
                    vy[j] = vy[j]! + impulse * wj * ny;
                    moving = true;
                    if (i === 0 && goal === null && !touched.includes(j)) {
                        touched.push(j);
                        caught = teamOf(j) === teamOf(piece) && touched.filter(t => teamOf(t) === teamOf(piece)).length === 2;
                    }
                    noise(i === 0 ? "kick" : "clash", approach);
                }
                // les pièces ne se chevauchent pas
                const push = D - d;
                px[i] = px[i]! - nx * push * wi;
                py[i] = py[i]! - ny * push * wi;
                px[j] = px[j]! + nx * push * wj;
                py[j] = py[j]! + ny * push * wj;
                if (caught) {
                    pass = j;
                    vx[0] = vy[0] = vx[j] = vy[j] = 0;
                }
            }
        }
        // murs, poteaux et filets
        for (let i = 0; i < n; i++) {
            const R = RADIUS[i]!;
            let x = px[i]!, y = py[i]!;
            if (x < R || x > PITCH_L - R || y < R || y > PITCH_W - R) {
                for (const [ax, ay, bx, by] of WALLS) {
                    const sx = bx - ax, sy = by - ay;
                    let t = ((x - ax) * sx + (y - ay) * sy) / (sx * sx + sy * sy);
                    t = t < 0 ? 0 : t > 1 ? 1 : t;
                    const ex = x - (ax + sx * t), ey = y - (ay + sy * t);
                    const e2 = ex * ex + ey * ey;
                    if (e2 >= R * R || e2 === 0) continue;
                    const e = Math.sqrt(e2);
                    const nx = ex / e, ny = ey / e;
                    x = x + nx * (R - e);
                    y = y + ny * (R - e);
                    const vn = vx[i]! * nx + vy[i]! * ny;
                    if (vn >= 0) continue;
                    // fond et côtés du filet : mous ; un poteau (bout du segment) est dur
                    const net = t > 0 && (bx < 0 || bx > PITCH_L);
                    noise("wall", net ? 0 : -vn);
                    const bounce = (1 + (net ? NET_E : WALL_E)) * vn;
                    vx[i] = vx[i]! - bounce * nx;
                    vy[i] = vy[i]! - bounce * ny;
                }
                // le ballon ne ressort pas du but
                if (i === 0 && goal !== null) {
                    const line = goal === 1 ? -R : PITCH_L + R;
                    if (goal === 1 ? x > line : x < line) {
                        x = line;
                        vx[0] = 0;
                    }
                }
            }
            px[i] = x;
            py[i] = y;
        }
        // tout le ballon a passé la ligne
        if (goal === null && (px[0]! < -FOOT_BALL_R || px[0]! > PITCH_L + FOOT_BALL_R)) {
            goal = px[0]! < 0 ? 1 : 0;
            goalStep = step;
            noise("goal", Math.sqrt(vx[0]! * vx[0]! + vy[0]! * vy[0]!));
        }
        if (frameEvery > 0 && (step + 1) % frameEvery === 0) frames.push(snapshot());
        if (goal !== null ? step - goalStep >= AFTER_GOAL_STEPS : !moving) break;
    }

    // passe reçue : le palet tourne autour du ballon, par le plus court, jusqu'à sa place
    const behind = pass === null ? null : behindBall(snapshot(), pass);
    if (pass !== null && behind) {
        const reach = RADIUS[pass]! + FOOT_BALL_R + CATCH_GAP;
        const ox = px[pass]! - px[0]!, oy = py[pass]! - py[0]!, l = Math.sqrt(ox * ox + oy * oy);
        let at = {x: ox / l, y: oy / l};
        const sin = at.x * behind.y - at.y * behind.x < 0 ? -TURN_SIN : TURN_SIN;
        for (let last = false; !last;) {
            last = at.x * behind.x + at.y * behind.y >= TURN_COS;
            at = last ? behind : rotate(at, TURN_COS, sin);
            px[pass] = px[0]! + at.x * reach;
            py[pass] = py[0]! + at.y * reach;
            step++;
            if (frameEvery > 0 && (step + 1) % frameEvery === 0) frames.push(snapshot());
        }
    }
    const pieces = snapshot();
    if (frameEvery > 0) frames.push(pieces);
    return {pieces, touched, goal, goalStep, pass, steps: step + 1, frames, noises};
}

// Animation : la flèche du tireur, puis les palets qui glissent en temps réel ; après, un instant de repos, ou la fête du but (ms)
export const FOOT_INTRO_MS = 450;
export const FOOT_OUTRO_MS = 350;
export const FOOT_GOAL_MS = 1900;

// Durée de l'animation complète d'un tir : le robot et le chrono attendent la fin
export const footShotDuration = (steps: number, goal: boolean) =>
    FOOT_INTRO_MS + steps * FOOT_DT * 1000 + (goal ? FOOT_GOAL_MS : FOOT_OUTRO_MS);

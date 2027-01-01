import {type FootMove, footPlay, type FootShotMove, type FootState, FORMATIONS} from "../foot.js";
import {
    DISC_R, discsOf, FOOT_BALL_R, FOOT_MAX_SPEED, GOAL_BOTTOM, GOAL_TOP, keeperOf, PITCH_L, PITCH_W, type Pieces, type Point, radiusOf,
} from "../footPhysics.js";
import {blunder, pick, type Random} from "./levels.js";

/*
 * Robot du foot de palets.
 * - Il liste les tirs possibles : le palet vise le « palet fantôme » (où il doit toucher le ballon pour l'envoyer vers
 *   un point du but, un coéquipier, ou le but après un rebond sur un côté), et les replis entre le ballon et son but.
 * - Les plus prometteurs (de plus en plus nombreux selon le niveau) sont joués pour de vrai dans le moteur, à plusieurs
 *   puissances : il garde le but, sinon une passe bien placée, sinon le tir qui laisse le moins de chances à l'autre.
 *   À partir de Difficile, il cherche aussi, après ses meilleures passes, s'il peut marquer au tir suivant.
 * - Puis il « rate » plus ou moins : erreur de visée et de puissance selon le niveau.
 */

// erreur de visée (degrés, à peu près l'écart type) et de puissance, par niveau
const AIM_ERROR = [8, 5, 3, 1.3, 0.5];
const POWER_ERROR = [0.25, 0.16, 0.1, 0.05, 0.02];
// tirs essayés dans le moteur, et puissances
const TRIED = [4, 8, 16, 40, 55];
const POWERS = [[0.7], [0.5, 0.9], [0.45, 0.9], [0.35, 0.65, 1], [0.35, 0.65, 1]];
// passes dont on regarde la suite, par niveau, et tirs essayés pour chacune
const FOLLOWED = [0, 0, 0, 2, 4];
const FOLLOW_TRIED = 5;
// ralentissement d'un palet, pour doser un repli (voir footPhysics.ts)
const GLIDE = 95;
// part de la vitesse gardée contre un mur : le ballon repart plus à plat
const WALL_KEEP = 0.7;

type Candidate = { piece: number; dir: Point; ease: number; power?: number };

const sub = (a: Point, b: Point): Point => ({x: a.x - b.x, y: a.y - b.y});
const len = (v: Point) => Math.sqrt(v.x * v.x + v.y * v.y);
const unit = (v: Point): Point => {
    const l = len(v) || 1;
    return {x: v.x / l, y: v.y / l};
};
const goalX = (seat: number) => seat === 0 ? PITCH_L : 0;

// Combien de pièces (sauf `skip`) gênent le passage d'une pièce de rayon `r` de `a` à `b`
function blockers(pieces: Pieces, a: Point, b: Point, r: number, skip: number[]): number {
    const d = sub(b, a), l = len(d), u = unit(d);
    let count = 0;
    pieces.forEach((p, i) => {
        if (skip.includes(i)) return;
        const o = sub(p, a), t = o.x * u.x + o.y * u.y;
        if (t > 0 && t < l && Math.abs(o.x * u.y - o.y * u.x) < r + radiusOf(i)) count++;
    });
    return count;
}

// Tirs de `seat` qui envoient le ballon vers un des points `aims`
function toward(pieces: Pieces, seat: number, aims: { at: Point; bonus: number; skip: number }[]): Candidate[] {
    const ball = pieces[0]!, list: Candidate[] = [];
    for (const {at, bonus, skip} of aims) {
        const way = sub(at, ball), u = unit(way);
        const onTheWay = blockers(pieces, ball, at, FOOT_BALL_R, [0, skip]);
        for (const piece of discsOf(seat)) {
            if (piece === skip) continue;
            const reach = radiusOf(piece) + FOOT_BALL_R;
            const run = sub({x: ball.x - u.x * reach, y: ball.y - u.y * reach}, pieces[piece]!);
            const dir = len(run) < 0.3 ? u : unit(run);
            // angle de coupe : 1 tout droit, 0 à 90°
            const cut = dir.x * u.x + dir.y * u.y;
            if (cut < 0.2) continue;
            const before = blockers(pieces, pieces[piece]!, {x: pieces[piece]!.x + run.x, y: pieces[piece]!.y + run.y}, radiusOf(piece), [0, piece]);
            list.push({piece, dir, ease: cut * 1.4 + bonus - 0.9 * (onTheWay + before) - (len(run) + len(way)) / PITCH_L});
        }
    }
    return list;
}

// Tirs au but, du plus facile au plus dur ; `banks` : aussi après un rebond sur un côté
function goalShots(pieces: Pieces, seat: number, banks: boolean): Candidate[] {
    const x = goalX(seat);
    const spots = [0.14, 0.32, 0.5, 0.68, 0.86].map(t => ({x, y: GOAL_TOP + (GOAL_BOTTOM - GOAL_TOP) * t}));
    const aims = spots.map(at => ({at, bonus: 0.6, skip: -1}));
    // viser l'image du but dans le mur, comme dans un miroir
    const mirror = (v: number, wall: number) => wall - (v - wall) / WALL_KEEP;
    if (banks) for (const at of spots.slice(1, 4)) for (const wall of [FOOT_BALL_R, PITCH_W - FOOT_BALL_R]) aims.push({at: {x, y: mirror(at.y, wall)}, bonus: 0.3, skip: -1});
    return toward(pieces, seat, aims).sort((a, b) => b.ease - a.ease);
}

function candidates(pieces: Pieces, seat: number, level: number): Candidate[] {
    const shots = goalShots(pieces, seat, level >= 3);
    if (level < 2) return shots;
    const passes = toward(pieces, seat, discsOf(seat).filter(i => i !== keeperOf(seat)).map(i => ({at: pieces[i]!, bonus: 0.4, skip: i})));
    const list = [...shots, ...passes];
    // replis, quand le ballon est dans mon camp : un palet entre lui et mon but
    const ball = pieces[0]!;
    if (level >= 3 && Math.abs(ball.x - goalX(1 - seat)) < PITCH_L / 2) {
        const home = {x: goalX(1 - seat), y: PITCH_W / 2};
        for (const t of [0.35, 0.65]) {
            const at = {x: ball.x + (home.x - ball.x) * t, y: ball.y + (home.y - ball.y) * t};
            for (const piece of discsOf(seat)) {
                const run = sub(at, pieces[piece]!), l = len(run);
                if (piece === keeperOf(seat) || l < DISC_R) continue;
                const power = Math.min(1, Math.sqrt(2 * GLIDE * l) / FOOT_MAX_SPEED);
                list.push({piece, dir: unit(run), power, ease: 0.7 - l / PITCH_L - 0.9 * blockers(pieces, pieces[piece]!, at, DISC_R, [piece])});
            }
        }
    }
    return list.sort((a, b) => b.ease - a.ease);
}

// Chances de marquer de `seat` au prochain tir, à vue d'œil
const threat = (pieces: Pieces, seat: number) => Math.max(-1, goalShots(pieces, seat, false)[0]?.ease ?? -1);

// Note d'un tir joué dans le moteur, pour la place `seat`
function rate(next: FootState, seat: 0 | 1, level: number): number {
    const {goal} = next.last!;
    if (goal !== null) return goal === seat ? 1000 : -1000;
    if (next.turn === seat) return 30 + 10 * threat(next.pieces, seat);
    // ballon loin de mon but, et adversaire mal placé
    const ahead = Math.abs(next.pieces[0]!.x - goalX(1 - seat)) / PITCH_L;
    return 20 * ahead - (level >= 3 ? 4 * threat(next.pieces, (1 - seat) as 0 | 1) : 0);
}

const real = (random: Random) => random(1_000_000) / 1_000_000;
// Bruit à peu près gaussien centré sur 0 (écart type ≈ 1)
const noise = (random: Random) => (real(random) + real(random) + real(random) - 1.5) * 2;

function withError({piece, dir, power}: FootShotMove, level: number, random: Random): FootShotMove {
    const a = noise(random) * AIM_ERROR[level - 1]! * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return {
        piece, dir: {x: dir.x * c - dir.y * s, y: dir.x * s + dir.y * c},
        power: Math.min(1, Math.max(0.1, power * (1 + noise(random) * POWER_ERROR[level - 1]!))),
    };
}

type Tried = { move: FootShotMove; next: FootState; score: number };

// Joue dans le moteur les `count` tirs les plus prometteurs
function tryShots(s: FootState, list: Candidate[], count: number, powers: number[], level: number): Tried[] {
    return list.slice(0, count).flatMap(c => (c.power === undefined ? powers : [c.power]).flatMap(power => {
        const move = {piece: c.piece, dir: c.dir, power};
        const next = footPlay(s, s.turn, move);
        return next ? [{move, next, score: rate(next, s.turn, level) + c.ease}] : [];
    }));
}

export function footBot(s: FootState, level: number, random: Random): FootMove {
    if (s.phase === "formation") return {attack: pick([...FORMATIONS], random), defence: pick([...FORMATIONS], random)};
    const seat = s.turn;
    const list = candidates(s.pieces, seat, level);

    // Débutant et Facile : souvent le premier tir venu. Aucun tir possible (ballon derrière tous ses palets) : pareil
    if (list.length === 0 || level <= 2 && blunder(level, random)) {
        const piece = pick(discsOf(seat), random);
        return withError({piece, dir: unit(sub(s.pieces[0]!, s.pieces[piece]!)), power: 0.4 + 0.5 * real(random)}, level, random);
    }

    const tried = tryShots(s, list, TRIED[level - 1]!, POWERS[level - 1]!, level).sort((a, b) => b.score - a.score);
    // Difficile et Expert : pas de but direct, quelle passe en prépare un ?
    if (level >= 4 && tried[0]!.score < 900) {
        for (const t of tried.filter(t => t.next.turn === seat).slice(0, FOLLOWED[level - 1])) {
            const after = tryShots(t.next, goalShots(t.next.pieces, seat, false), FOLLOW_TRIED, [0.9], level);
            if (after.some(a => a.score > 900)) t.score += 100;
        }
        tried.sort((a, b) => b.score - a.score);
    }
    return withError(tried[0]!.move, level, random);
}

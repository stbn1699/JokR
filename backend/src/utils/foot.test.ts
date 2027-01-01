import {describe, expect, it} from "vitest";
import {
    DEFAULT_FORMATIONS, footClock, FORMATIONS, footPlay, footStart, type FootState, footTick, footView, formationSpots, kickoffPieces,
} from "./foot.js";
import {
    DISC_R, discsOf, FOOT_BALL_R, FOOT_MAX_SPEED, GOAL_BOTTOM, GOAL_TOP, NET_D, PITCH_L, PITCH_W, type Pieces, radiusOf, simulateFoot,
} from "./footPhysics.js";
import {defaultSettings} from "./gameSettings.js";
import {footBot} from "./bots/foot.js";

const MID = PITCH_W / 2;
const RIGHT = {x: 1, y: 0}, LEFT = {x: -1, y: 0};

// Toutes les pièces rangées le long des murs, puis celles du test à leur place
function board(placed: Record<number, { x: number; y: number }>): Pieces {
    return Array.from({length: 13}, (_, i) => placed[i] ?? (i === 0 ? {x: PITCH_L / 2, y: MID}
        : {x: 20 + ((i - 1) % 6) * 24, y: i <= 6 ? 7 : PITCH_W - 7}));
}

// Match commencé, avec ces pièces, au tour de `turn`
function match(placed: Record<number, { x: number; y: number }>, turn: 0 | 1 = 0, extra: Partial<FootState> = {}): FootState {
    let s = footStart(0);
    s = footPlay(s, 0, DEFAULT_FORMATIONS)!;
    s = footPlay(s, 1, DEFAULT_FORMATIONS)!;
    return {...s, pieces: board(placed), turn, ...extra};
}

const overlap = (pieces: Pieces) => pieces.some((p, i) => pieces.some((q, j) =>
    j > i && Math.hypot(p.x - q.x, p.y - q.y) < radiusOf(i) + radiusOf(j) - 0.05));

describe("foot : physique", () => {
    it("garde toutes les pièces dans le terrain ou les filets, sans chevauchement, et s'arrête vite", () => {
        let pieces = kickoffPieces([null, null], 0);
        for (let i = 0; i < 60; i++) {
            const seat = i % 2, piece = discsOf(seat)[i % 6]!;
            const a = i * 2.4;
            const shot = simulateFoot(pieces, piece, {x: Math.cos(a), y: Math.sin(a)}, FOOT_MAX_SPEED);
            expect(shot.steps).toBeLessThan(480 * 8);
            shot.pieces.forEach((p, n) => {
                const r = radiusOf(n) - 0.5;
                expect(p.y).toBeGreaterThan(r);
                expect(p.y).toBeLessThan(PITCH_W - r);
                expect(p.x).toBeGreaterThan(-NET_D + r);
                expect(p.x).toBeLessThan(PITCH_L + NET_D - r);
            });
            expect(overlap(shot.pieces)).toBe(false);
            pieces = shot.goal === null ? shot.pieces : kickoffPieces([null, null], 0);
        }
    });

    it("donne le même résultat avec ou sans animation", () => {
        const pieces = kickoffPieces([null, null], 0);
        const plain = simulateFoot(pieces, 6, RIGHT, 200), animated = simulateFoot(pieces, 6, RIGHT, 200, 4);
        expect(animated.pieces).toEqual(plain.pieces);
        expect(animated.steps).toBe(plain.steps);
        expect(animated.frames.at(-1)).toEqual(plain.pieces);
        expect(plain.noises).toEqual([]);
        expect(animated.noises[0]!.kind).toBe("kick");
    });

    it("envoie le ballon plus vite que le palet qui le frappe, et rebondir sur les murs", () => {
        const shot = simulateFoot(board({0: {x: 60, y: MID}, 2: {x: 50, y: MID}}), 2, RIGHT, 60);
        expect(shot.pieces[0]!.x).toBeGreaterThan(shot.pieces[2]!.x + 10);
        // vers le mur, hors du but
        const wall = simulateFoot(board({0: {x: PITCH_L - 20, y: 20}, 2: {x: PITCH_L - 32, y: 20}}), 2, RIGHT, 200);
        expect(wall.goal).toBeNull();
        expect(wall.pieces[0]!.x).toBeLessThan(PITCH_L - FOOT_BALL_R);
    });

    it("compte le but quand tout le ballon a passé la ligne, et le garde dans le filet", () => {
        const shot = simulateFoot(board({0: {x: PITCH_L - 20, y: MID}, 2: {x: PITCH_L - 32, y: MID}}), 2, RIGHT, 150);
        expect(shot.goal).toBe(0);
        expect(shot.pieces[0]!.x).toBeGreaterThanOrEqual(PITCH_L + FOOT_BALL_R);
        expect(shot.pieces[0]!.y).toBeGreaterThan(GOAL_TOP);
        expect(shot.pieces[0]!.y).toBeLessThan(GOAL_BOTTOM);
    });
});

describe("foot : formations", () => {
    it("placent cinq joueurs et un gardien dans leur camp, sans se toucher, de chaque côté", () => {
        for (const mine of FORMATIONS) {
            expect(mine.split("-").reduce((n, v) => n + Number(v), 0)).toBe(6);
            for (const side of ["attack", "defence"] as const) {
                expect(formationSpots(mine, side)).toHaveLength(6);
                for (const p of formationSpots(mine, side)) expect(p.x + DISC_R).toBeLessThan(PITCH_L / 2);
            }
            for (const other of FORMATIONS) {
                for (const kickoff of [0, 1] as const) {
                    const pieces = kickoffPieces([{attack: mine, defence: mine}, {attack: other, defence: other}], kickoff);
                    expect(pieces).toHaveLength(13);
                    expect(overlap(pieces)).toBe(false);
                }
            }
        }
    });

    it("sont choisies dans n'importe quel ordre, une fois, et cachées à l'autre jusqu'au coup d'envoi", () => {
        const s = footStart(1);
        expect(s).toMatchObject({phase: "formation", turn: 0, kickoff: 1});
        expect(footPlay(s, 0, {attack: "4-4-2", defence: "1-4-1"})).toBeNull();
        expect(footPlay(s, 0, {piece: 1, dir: RIGHT, power: 1})).toBeNull();
        const one = footPlay(s, 1, {attack: "1-2-3", defence: "1-3-2"})!;
        expect(one).toMatchObject({phase: "formation", ready: [false, true], turn: 0});
        expect(footPlay(one, 1, DEFAULT_FORMATIONS)).toBeNull();
        expect(footView(one, 1).formations[1]).toEqual({attack: "1-2-3", defence: "1-3-2"});
        for (const seat of [0, -1]) expect(footView(one, seat).formations[1]).toBeNull();
        const both = footPlay(one, 0, DEFAULT_FORMATIONS)!;
        expect(both).toMatchObject({phase: "play", turn: 1});
        // la place 1 engage : elle a sa formation d'attaque, l'autre sa défense
        expect(both.pieces[8]!.x).toBeCloseTo(PITCH_L - formationSpots("1-2-3", "attack")[1]!.x);
        expect(both.pieces[2]!.x).toBeCloseTo(formationSpots("1-4-1", "defence")[1]!.x);
        expect(footView(both, 0).formations[1]).toEqual({attack: "1-2-3", defence: "1-3-2"});
    });
});

describe("foot : tours et buts", () => {
    it("refuse un tir hors tour, avec un palet adverse, trop faible ou mal formé", () => {
        const s = match({});
        const shot = {piece: 2, dir: RIGHT, power: 0.5};
        expect(footPlay(s, 0, shot)).not.toBeNull();
        expect(footPlay(s, 1, {...shot, piece: 8})).toBeNull();
        for (const bad of [{piece: 8}, {piece: 0}, {piece: 1.5}, {piece: "2"}, {power: 0.01}, {power: 1.2}, {power: NaN}, {dir: {x: 0, y: 0}}, {dir: null}, {dir: {x: Infinity, y: 0}}]) {
            expect(footPlay(s, 0, {...shot, ...bad})).toBeNull();
        }
        expect(footPlay(s, 0, null)).toBeNull();
    });

    it("passe la main après un tir, même si le ballon n'est pas touché", () => {
        const next = footPlay(match({}), 0, {piece: 2, dir: RIGHT, power: 0.1})!;
        expect(next).toMatchObject({turn: 1, shots: 1, last: {seat: 0, piece: 2, goal: null, pass: null}});
    });

    it("fait rejouer après une passe à un coéquipier, pas quand le ballon va à l'adversaire", () => {
        const pass = footPlay(match({0: {x: 60, y: 30}, 2: {x: 50, y: 30}, 3: {x: 90, y: 30}}), 0, {piece: 2, dir: RIGHT, power: 0.5})!;
        expect(pass).toMatchObject({turn: 0, last: {pass: 3}});
        const lost = footPlay(match({0: {x: 60, y: 30}, 2: {x: 50, y: 30}, 8: {x: 90, y: 30}}), 0, {piece: 2, dir: RIGHT, power: 0.5})!;
        expect(lost).toMatchObject({turn: 1, last: {pass: null}});
    });

    it("colle le ballon au palet qui reçoit, puis le place derrière, face au but adverse", () => {
        for (const seat of [0, 1] as const) {
            const flip = (x: number) => seat === 0 ? x : PITCH_L - x;
            const from = 2 + seat * 6, to = from + 1;
            const s = match({0: {x: flip(60), y: 30}, [from]: {x: flip(50), y: 30}, [to]: {x: flip(90), y: 30}}, seat);
            const {pieces, last} = footPlay(s, seat, {piece: from, dir: seat === 0 ? RIGHT : LEFT, power: 1})!;
            expect(last!.pass).toBe(to);
            const ball = pieces[0]!, disc = pieces[to]!;
            // le ballon s'est arrêté au contact, le palet est de l'autre côté, aligné avec le centre du but
            expect(flip(ball.x)).toBeCloseTo(90 - DISC_R - FOOT_BALL_R, 0);
            expect(Math.hypot(ball.x - disc.x, ball.y - disc.y)).toBeCloseTo(DISC_R + FOOT_BALL_R, 0);
            expect(flip(disc.x)).toBeLessThan(flip(ball.x) - 7);
            const goal = {x: flip(PITCH_L), y: MID};
            expect((goal.x - ball.x) * (ball.y - disc.y) - (goal.y - ball.y) * (ball.x - disc.x)).toBeCloseTo(0, 3);
        }
    });

    it("place le palet au plus près quand un mur ou un autre palet prend la place", () => {
        // ballon reçu le long du mur de son camp : pas la place derrière lui ; puis un adversaire juste derrière
        const corner = simulateFoot(board({0: {x: 6, y: 42}, 1: {x: 40, y: 50}, 2: {x: 6, y: 52}, 3: {x: 6, y: 20}}), 2, {x: 0, y: -1}, 120);
        const crowded = simulateFoot(board({0: {x: 60, y: 30}, 2: {x: 50, y: 30}, 3: {x: 90, y: 30}, 8: {x: 70, y: 41}}), 2, RIGHT, 150);
        for (const {pieces, pass} of [corner, crowded]) {
            expect(pass).toBe(3);
            expect(overlap(pieces)).toBe(false);
            expect(pieces[3]!.x).toBeGreaterThan(DISC_R - 0.01);
            expect(pieces[3]!.y).toBeGreaterThan(DISC_R - 0.01);
        }
    });

    it("limite les passes d'affilée, et repart de zéro au tour suivant", () => {
        const placed = {0: {x: 60, y: 30}, 2: {x: 50, y: 30}, 3: {x: 90, y: 30}};
        const pass = {piece: 2, dir: RIGHT, power: 0.5};
        expect(match(placed).rules.passes).toBe("2");
        expect(footPlay(match(placed), 0, pass)).toMatchObject({turn: 0, passes: 1});
        expect(footPlay(match(placed, 0, {passes: 1}), 0, pass)).toMatchObject({turn: 0, passes: 2});
        // la troisième : le ballon est bien reçu, mais c'est à l'autre
        expect(footPlay(match(placed, 0, {passes: 2}), 0, pass)).toMatchObject({turn: 1, passes: 0, last: {pass: 3}});
        const free = match(placed, 0, {passes: 9});
        expect(footPlay({...free, rules: {...free.rules, passes: "0"}}, 0, pass)).toMatchObject({turn: 0, passes: 10});
        expect(footTick(match(placed, 0, {passes: 2}))).toMatchObject({turn: 1, passes: 0});
    });

    it("compte une passe même si un adversaire touche le ballon entre les deux", () => {
        // le ballon tape l'adversaire, puis revient sur un coéquipier placé derrière le tireur
        const s = match({0: {x: 60, y: 30}, 2: {x: 51, y: 30}, 8: {x: 75, y: 30}, 3: {x: 62, y: 42}});
        const {touched} = simulateFoot(s.pieces, 2, RIGHT, FOOT_MAX_SPEED);
        const team = touched.filter(p => p <= 6);
        expect(footPlay(s, 0, {piece: 2, dir: RIGHT, power: 1})!.turn).toBe(team.length >= 2 ? 0 : 1);
        expect(touched[1]).toBe(8);
    });

    it("après un but, replace tout le monde et fait engager celui qui a encaissé", () => {
        const s = match({0: {x: PITCH_L - 20, y: MID}, 2: {x: PITCH_L - 32, y: MID}});
        const next = footPlay(s, 0, {piece: 2, dir: RIGHT, power: 0.7})!;
        expect(next).toMatchObject({score: [1, 0], turn: 1, kickoff: 1, winner: null, last: {goal: 0}});
        expect(next.pieces).toEqual(kickoffPieces([DEFAULT_FORMATIONS, DEFAULT_FORMATIONS], 1));
    });

    it("donne le but contre son camp à l'adversaire", () => {
        const s = match({0: {x: 20, y: MID}, 2: {x: 32, y: MID}});
        expect(footPlay(s, 0, {piece: 2, dir: LEFT, power: 0.7})).toMatchObject({score: [0, 1], turn: 0, last: {seat: 0, goal: 1}});
    });

    it("s'arrête au nombre de buts réglé, sans replacer les pièces", () => {
        const s = match({0: {x: PITCH_L - 20, y: MID}, 2: {x: PITCH_L - 32, y: MID}}, 0, {score: [2, 2]});
        const end = footPlay(s, 0, {piece: 2, dir: RIGHT, power: 0.7})!;
        expect(end).toMatchObject({score: [3, 2], winner: 0});
        expect(end.pieces[0]!.x).toBeGreaterThan(PITCH_L);
        expect(footPlay(end, end.turn, {piece: 2, dir: RIGHT, power: 0.7})).toBeNull();
    });
});

describe("foot : temps par tir", () => {
    it("choisit les formations par défaut, puis passe le tour quand le temps est écoulé", () => {
        const s = footPlay(footStart(0), 1, {attack: "1-2-3", defence: "1-2-3"})!;
        expect(footClock(s)!.key).toBe("formation");
        const play = footTick(s);
        expect(play).toMatchObject({phase: "play", turn: 0, formations: [DEFAULT_FORMATIONS, {attack: "1-2-3"}]});
        const passed = footTick(play);
        expect(passed).toMatchObject({turn: 1, idle: 1, shots: 0});
        expect(footClock(passed)!.key).not.toBe(footClock(play)!.key);
        // un tir remet le compte à zéro
        expect(footPlay(passed, 1, {piece: 8, dir: LEFT, power: 0.3})!.idle).toBe(0);
    });

    it("attend la fin de l'animation, s'arrête si plus personne ne joue, et n'existe pas sans limite", () => {
        const s = match({});
        const after = footPlay(s, 0, {piece: 2, dir: RIGHT, power: 1})!;
        expect(footClock(after)!.ms).toBeGreaterThan(footClock(s)!.ms);
        let idle = s;
        for (let i = 0; i < 6; i++) idle = footTick(idle);
        expect(footClock(idle)).toBeNull();
        expect(footClock(footStart(0, {...defaultSettings("foot"), time: "0"}))).toBeNull();
    });
});

describe("robot du foot de palets", () => {
    // tirage au sort reproductible
    const seeded = (seed: number) => (max: number) => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return Math.floor(seed / 4294967296 * max);
    };

    it.each([1, 2, 3, 4, 5])("niveau %i : choisit ses formations puis ne joue que des coups permis", level => {
        const random = seeded(level);
        let s = footStart(level);
        for (let i = 0; i < 25 && s.winner === null; i++) {
            const next = footPlay(s, s.turn, footBot(s, level, random));
            expect(next).not.toBeNull();
            s = next!;
        }
        expect(s.shots).toBeGreaterThan(0);
    });

    it("l'Expert marque quand le but est ouvert, des deux côtés", () => {
        for (const seat of [0, 1] as const) {
            const s = footPlay(footPlay(footStart(seat), 0, DEFAULT_FORMATIONS)!, 1, DEFAULT_FORMATIONS)!;
            const mirror = (x: number) => seat === 0 ? x : 168 - x;
            const mine = 1 + seat * 6, other = 7 - seat * 6;
            // ballon devant le but, un palet derrière lui, tous les adversaires loin
            const pieces = s.pieces.map((p, i) => i === 0 ? {x: mirror(140), y: 50} : i === mine + 5 ? {x: mirror(122), y: 50}
                : i >= other && i < other + 6 ? {x: mirror(20), y: 8 + (i - other) * 15} : {x: mirror(60), y: 8 + (i - mine) * 15});
            const next = footPlay({...s, pieces, turn: seat}, seat, footBot({...s, pieces, turn: seat}, 5, seeded(3)))!;
            expect(next.last!.goal).toBe(seat);
        }
    });
});

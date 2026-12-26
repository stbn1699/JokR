import {describe, expect, it} from "vitest";
import {billardPlay, type BillardRules, billardStart, type BillardState, ballsInPlay, oppositePocket} from "./billard.js";
import {BALL_R, type Balls, simulate, TABLE_H, TABLE_W} from "./billardPhysics.js";
import {billardBot} from "./bots/billard.js";
import {defaultSettings} from "./gameSettings.js";

function seeded(seed: number) {
    let a = seed;
    return (max: number) => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * max);
    };
}

const rules = (over: Partial<BillardRules>): BillardRules => ({...defaultSettings("billard"), ...over});

// Table avec seulement les billes données, en jeu
function table(balls: Record<number, { x: number; y: number }>, settings: Partial<BillardRules>, over: Partial<BillardState> = {}): BillardState {
    const all: Balls = Array(16).fill(null);
    for (const [b, p] of Object.entries(balls)) all[Number(b)] = p;
    return {...billardStart(0, seeded(1), rules(settings)), balls: all, ballInHand: false, kitchen: false, breakShot: false, ...over};
}

const up = {x: 0, y: -1};
// une bille devant la poche du milieu en haut (numéro 1), la blanche derrière elle
const EASY = {x: TABLE_W / 2, y: 10}, BEHIND = {x: TABLE_W / 2, y: 30};
const red: BillardState["groups"] = ["red", "yellow"];

describe("billard : dispositions", () => {
    it("pose toutes les billes sans chevauchement, sur la table, devant la ligne", () => {
        for (const variant of ["huit", "neuf", "suite"] as const) for (const count of ["15", "7"] as const) {
            for (const rack of ["triangle", "eparpillees", "camps", "ligne", "cercle"] as const) for (let seed = 1; seed < 6; seed++) {
                const s = billardStart(0, seeded(seed), rules({variant, balls: count, rack}));
                const placed = s.balls.flatMap((b, i) => b && i !== 0 ? [{i, ...b}] : []);
                expect(placed.map(p => p.i)).toEqual(ballsInPlay(s.rules));
                for (const a of placed) {
                    expect(a.x).toBeGreaterThan(TABLE_W / 4 + 2 * BALL_R);
                    expect(a.x).toBeLessThan(TABLE_W - BALL_R);
                    expect(Math.abs(a.y - TABLE_H / 2)).toBeLessThan(TABLE_H / 2 - BALL_R);
                    for (const b of placed) if (a.i < b.i) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * BALL_R);
                }
            }
        }
    });
});

describe("billard : la 8", () => {
    const eight = (settings: Partial<BillardRules>, over: Partial<BillardState> = {}) => table({0: BEHIND, 8: EASY, 9: {x: 20, y: 80}}, settings, {groups: red, ...over});

    it("poche annoncée : obligatoire, et la bonne", () => {
        const s = eight({eight: "annoncee"});
        expect(billardPlay(s, 0, {dir: up, power: 0.2})).toBeNull();
        expect(billardPlay(s, 0, {dir: up, power: 0.2, pocket: 6})).toBeNull();
        expect(billardPlay(s, 0, {dir: up, power: 0.2, pocket: 1})!.winner).toBe(0);
        expect(billardPlay(s, 0, {dir: up, power: 0.2, pocket: 0})!.winner).toBe(1);
    });

    it("poche opposée : retenue quand la dernière bille tombe", () => {
        expect([0, 1, 2, 3, 4, 5].map(oppositePocket)).toEqual([5, 4, 3, 2, 1, 0]);
        const s = table({0: BEHIND, 1: EASY, 8: {x: 150, y: 70}}, {eight: "opposee"}, {groups: red});
        const t = billardPlay(s, 0, {dir: up, power: 0.2})!;
        expect(t).toMatchObject({turn: 0, eightPocket: [4, null], winner: null});
        expect(billardPlay(eight({eight: "opposee"}, {eightPocket: [4, null]}), 0, {dir: up, power: 0.2})!.winner).toBe(1);
        expect(billardPlay(eight({eight: "opposee"}, {eightPocket: [1, null]}), 0, {dir: up, power: 0.2})!.winner).toBe(0);
    });

    it("par une bande : tout droit perd, et la physique compte les bandes de chaque bille", () => {
        expect(billardPlay(eight({eight: "bande1"}), 0, {dir: up, power: 0.2})!.winner).toBe(1);
        // droit sur le grand côté, loin des poches : la bille touche la bande du haut puis celle du bas
        const r = simulate(table({0: {x: 58, y: 60}, 8: {x: 60, y: 20}}, {}).balls, up, 450);
        expect(r.rails[8]).toBeGreaterThanOrEqual(2);
        // tombée ou non, la poche notée va avec la bille
        expect(r.pockets[8] !== null).toBe(r.pocketed.includes(8));
    });

    it("le robot rentre la 8 par une bande", () => {
        let wins = 0;
        for (let i = 0; i < 12; i++) {
            const at = seeded(100 + i);
            const s = table({0: {x: 20 + at(70), y: 15 + at(70)}, 8: {x: 100 + at(70), y: 15 + at(70)}, 9: {x: 10, y: 50}}, {eight: "bande1"}, {groups: red});
            const next = billardPlay(s, 0, billardBot(s, 5, seeded(i)))!;
            expect(next).not.toBeNull();
            if (next.winner === 0) wins++;
        }
        expect(wins).toBeGreaterThan(0);
    });
});

describe("billard : fautes et réglages", () => {
    const miss = {dir: {x: 0, y: 1}, power: 0.1};
    const two = (foul: BillardRules["foul"]) => billardPlay(table({0: {x: 60, y: 50}, 1: {x: 150, y: 20}, 9: {x: 150, y: 80}}, {foul}), 0, miss)!;

    it("blanche en main, derrière la ligne, ou deux coups", () => {
        expect(two("main")).toMatchObject({turn: 1, ballInHand: true, kitchen: false, extra: false});
        expect(two("ligne")).toMatchObject({turn: 1, ballInHand: true, kitchen: true});
        const s = two("deux");
        expect(s).toMatchObject({turn: 1, ballInHand: false, extra: true});
        // il touche une bille et une bande sans rien rentrer : il garde la main une fois, pas deux
        const quiet = {...s, balls: s.balls.map((b, i) => i === 0 ? {x: 60, y: 60} : i === 9 ? {x: 60, y: 20} : b), groups: red};
        const once = billardPlay(quiet, 1, {dir: up, power: 0.25})!;
        expect(once.last!.foul).toBeNull();
        expect(once).toMatchObject({turn: 1, extra: false});
        expect(billardPlay({...quiet, extra: false}, 1, {dir: up, power: 0.25})!.turn).toBe(0);
    });

    it("effets interdits : ignorés", () => {
        const s = table({0: BEHIND, 1: {x: 150, y: 20}}, {spin: "non"});
        expect(billardPlay(s, 0, {dir: up, power: 0.2, spin: {x: 1, y: 0}})!.last!.spin).toBeUndefined();
    });
});

describe("billard : jeu de la 9 et à la suite", () => {
    it("jeu de la 9 : la plus petite d'abord, la 9 gagne, ou revient sur une faute", () => {
        const direct = table({0: BEHIND, 9: EASY, 2: {x: 20, y: 80}}, {variant: "neuf"});
        const foul = billardPlay(direct, 0, {dir: up, power: 0.2})!;
        expect(foul.last!.foul).toBe("wrong-first");
        expect(foul).toMatchObject({winner: null, turn: 1});
        expect(foul.balls[9]).not.toBeNull();
        expect(billardPlay({...direct, balls: direct.balls.map((b, i) => i === 2 ? null : b)}, 0, {dir: up, power: 0.2})!.winner).toBe(0);
    });

    it("à la suite : seule la suivante compte, les autres reviennent", () => {
        const s = table({0: BEHIND, 1: EASY, 2: {x: 20, y: 80}}, {variant: "suite", balls: "7"});
        expect(billardPlay(s, 0, {dir: up, power: 0.2})).toMatchObject({turn: 0, score: [1, 0], winner: null});
        const early = table({0: BEHIND, 3: EASY, 2: {x: 20, y: 80}}, {variant: "suite", balls: "7"});
        const t = billardPlay(early, 0, {dir: up, power: 0.2})!;
        expect(t).toMatchObject({turn: 1, score: [0, 0]});
        expect(t.balls[3]).not.toBeNull();
        expect(billardPlay({...s, score: [3, 0]}, 0, {dir: up, power: 0.2})!.winner).toBe(0);
    });
});

describe("billard : départ", () => {
    const racks = ["triangle", "eparpillees", "camps", "ligne", "cercle"] as const;
    const cases: Partial<BillardRules>[] = [{variant: "neuf"}, ...racks.flatMap(rack => (["huit", "suite"] as const).flatMap(variant =>
        (["15", "7"] as const).map(balls => ({rack, variant, balls}))))];
    it.each(cases)("aucune bille n'en chevauche une autre : %o", settings => {
        for (let seed = 1; seed < 20; seed++) {
            const s = billardStart(seed, seeded(seed), rules(settings));
            const placed = s.balls.flatMap(b => b ? [b] : []);
            expect(placed).toHaveLength(ballsInPlay(rules(settings)).length + 1);
            placed.forEach((a, i) => placed.slice(i + 1).forEach(b => expect(Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)).toBeGreaterThanOrEqual(2 * BALL_R)));
            for (const p of placed) expect(p.x >= BALL_R && p.x <= TABLE_W - BALL_R && p.y >= BALL_R && p.y <= TABLE_H - BALL_R).toBe(true);
        }
    });
});

describe("billard : parties de robots", () => {
    const cases: Partial<BillardRules>[] = [
        {variant: "neuf"}, {variant: "suite", balls: "7", rack: "ligne", foul: "deux"},
        {balls: "7", eight: "annoncee", foul: "ligne"}, {balls: "7", eight: "opposee", rack: "cercle"},
        {balls: "7", eight: "bande1", rack: "camps"}, {balls: "7", eight: "bande2", rack: "eparpillees"},
    ];
    it.each(cases)("finit : %o", settings => {
        const random = seeded(11);
        let s = billardStart(0, random, rules(settings));
        let i = 0;
        for (; i < 400 && s.winner === null; i++) {
            const next = billardPlay(s, s.turn, billardBot(s, 4, random));
            if (!next) throw new Error("coup refusé");
            s = next;
        }
        expect(s.winner).not.toBeNull();
    }, 60_000);
});

import {describe, expect, it} from "vitest";
import {billardPlay, billardStart, type BillardState, canPlaceCue, groupOf} from "./billard.js";
import {BALL_R, type Balls, simulate, TABLE_H} from "./billardPhysics.js";
import {billardBot} from "./bots/billard.js";

// Hasard reproductible
function seeded(seed: number) {
    let x = seed;
    return (max: number) => {
        x = (x * 1103515245 + 12345) % 2147483648;
        return x % max;
    };
}

// Table avec seulement les billes données (les autres tombées), en jeu (pas la casse)
function table(balls: Record<number, { x: number; y: number }>, over: Partial<BillardState> = {}): BillardState {
    const all: Balls = Array(16).fill(null);
    for (const [b, p] of Object.entries(balls)) all[Number(b)] = p;
    return {...billardStart(0, () => 0), balls: all, turn: 0, groups: null, ballInHand: false, kitchen: false, breakShot: false, winner: null, shots: 0, last: null, ...over};
}

const up = {x: 0, y: -1};

describe("billard : triangle", () => {
    it("pose 15 billes sans chevauchement, la 8 au centre, un coin de chaque groupe au fond", () => {
        for (let seed = 1; seed < 30; seed++) {
            const s = billardStart(seed, seeded(seed));
            const placed = s.balls.flatMap((b, i) => b && i !== 0 ? [{i, ...b}] : []);
            expect(placed).toHaveLength(15);
            for (const a of placed) for (const b of placed) {
                if (a.i < b.i) expect(Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)).toBeGreaterThanOrEqual(2 * BALL_R);
            }
            const back = placed.filter(p => Math.abs(p.x - Math.max(...placed.map(q => q.x))) < 0.01).sort((a, b) => a.y - b.y);
            expect(groupOf(back[0]!.i)).not.toBe(groupOf(back[4]!.i));
            expect(s.balls[8]!.y).toBeCloseTo(TABLE_H / 2);
            expect(s).toMatchObject({ballInHand: true, kitchen: true, breakShot: true, turn: seed % 2 === 0 ? 0 : 1});
        }
    });

    it("refuse la blanche devant la ligne de casse ou sur une bille", () => {
        const s = billardStart(0, seeded(1));
        expect(billardPlay(s, 0, {dir: {x: 1, y: 0}, power: 1, place: {x: 120, y: 50}})).toBeNull();
        expect(canPlaceCue(s.balls, {x: 40, y: 50}, true)).toBe(true);
        expect(billardPlay(s, 1, {dir: {x: 1, y: 0}, power: 1, place: {x: 40, y: 50}})).toBeNull();
        const next = billardPlay(s, 0, {dir: {x: 1, y: 0}, power: 1, place: {x: 40, y: 50}})!;
        expect(next.breakShot).toBe(false);
        expect(next.shots).toBe(1);
        expect(next.last!.from[0]).toEqual({x: 40, y: 50});
    });
});

describe("billard : physique", () => {
    it("est déterministe et l'animation retombe sur le résultat", () => {
        const s = billardStart(0, seeded(7));
        const from = [...s.balls];
        const a = simulate(from, {x: 1, y: 0.01}, 450);
        const b = simulate(from, {x: 1, y: 0.01}, 450, 4);
        expect(b.balls).toEqual(a.balls);
        expect(b.frames.at(-1)).toEqual(a.balls);
        expect(a.firstHit).not.toBeNull();
        // tout s'arrête en quelques secondes
        expect(a.steps * (1 / 480)).toBeLessThan(10);
    });

    it("rentre une bille droite dans la poche du milieu", () => {
        const r = simulate(table({0: {x: 100, y: 60}, 1: {x: 100, y: 20}}).balls, up, 200);
        expect(r.pocketed).toEqual([1]);
        expect(r.firstHit).toBe(1);
    });
});

describe("billard : effet", () => {
    // la blanche sous la bille 1, droit vers la poche du milieu en haut
    const straight = (spin?: { x: number; y: number }) => simulate(table({0: {x: 100, y: 60}, 1: {x: 100, y: 20}}).balls, up, 200, 4, spin);

    it("ne change rien frappée au centre", () => {
        expect(straight({x: 0, y: 0}).balls).toEqual(straight().balls);
    });

    it("fait suivre la blanche (coulé) ou la fait revenir (rétro)", () => {
        const stun = straight().balls[0]!;
        const follow = straight({x: 0, y: 1});
        const draw = straight({x: 0, y: -0.5});
        expect(follow.pocketed).toContain(1);
        expect(draw.pocketed).toEqual([1]);
        // coulé : plus haut que sans effet (ou dans la poche derrière la 1)
        expect(follow.balls[0] === null || follow.balls[0].y < stun.y - 5).toBe(true);
        // rétro : revient vers le bas
        expect(draw.balls[0]!.y).toBeGreaterThan(stun.y + 10);
        // l'animation retombe sur le résultat
        expect(draw.frames.at(-1)).toEqual(draw.balls);
    });

    it("dévie la blanche du côté frappé après une bande", () => {
        const alone = (x: number) => simulate(table({0: {x: 60, y: 60}}).balls, up, 100, 0, {x, y: 0}).balls[0]!;
        expect(alone(0).x).toBeCloseTo(60);
        // vers le haut, la droite du joueur est à droite de la table
        expect(alone(0.8).x).toBeGreaterThan(65);
        expect(alone(-0.8).x).toBeLessThan(55);
    });

    it("refuse un point hors de la blanche", () => {
        const s = table({0: {x: 100, y: 60}, 1: {x: 100, y: 20}, 8: {x: 30, y: 80}});
        expect(billardPlay(s, 0, {dir: up, power: 0.4, spin: {x: 0.9, y: 0.9}})).toBeNull();
        expect(billardPlay(s, 0, {dir: up, power: 0.4, spin: {x: 0, y: -0.7}})!.last!.spin).toEqual({x: 0, y: -0.7});
        expect(billardPlay(s, 0, {dir: up, power: 0.4, spin: {x: 0, y: 0}})!.last!.spin).toBeUndefined();
    });
});

describe("billard : règles", () => {
    it("rejoue après avoir rentré une bille, et prend son groupe", () => {
        const s = billardPlay(table({0: {x: 100, y: 60}, 1: {x: 100, y: 20}, 8: {x: 30, y: 80}, 9: {x: 170, y: 80}}), 0, {dir: up, power: 0.45})!;
        expect(s.last!.pocketed).toEqual([1]);
        expect(s.last!.foul).toBeNull();
        expect(s.groups).toEqual(["red", "yellow"]);
        expect(s.turn).toBe(0);
    });

    it("donne la blanche en main à l'adversaire après une faute", () => {
        // aucune bille touchée
        const s = billardPlay(table({0: {x: 100, y: 60}, 1: {x: 30, y: 20}, 8: {x: 30, y: 80}}), 0, {dir: {x: 1, y: 0}, power: 0.3})!;
        expect(s.last!.foul).toBe("no-hit");
        expect(s).toMatchObject({turn: 1, ballInHand: true});
        // blanche dans la poche
        const t = billardPlay(table({0: {x: 100, y: 30}, 1: {x: 30, y: 20}, 8: {x: 30, y: 80}}), 0, {dir: up, power: 0.5})!;
        expect(t.last!.foul).toBe("scratch");
        expect(t.balls[0]).toBeNull();
        expect(billardPlay(t, 1, {dir: up, power: 0.5})).toBeNull();
        expect(billardPlay(t, 1, {dir: up, power: 0.5, place: {x: 60, y: 60}})).not.toBeNull();
    });

    it("compte faute la mauvaise bille touchée en premier", () => {
        const s = billardPlay(table({0: {x: 100, y: 60}, 9: {x: 100, y: 40}, 1: {x: 30, y: 20}, 8: {x: 30, y: 80}}, {groups: ["red", "yellow"]}),
            0, {dir: up, power: 0.4})!;
        expect(s.last!.foul).toBe("wrong-first");
        expect(s.turn).toBe(1);
    });

    it("la 8 trop tôt fait perdre, la 8 après son groupe fait gagner", () => {
        const early = billardPlay(table({0: {x: 100, y: 60}, 8: {x: 100, y: 20}, 1: {x: 30, y: 80}}), 0, {dir: up, power: 0.45})!;
        expect(early.winner).toBe(1);
        const late = billardPlay(table({0: {x: 100, y: 60}, 8: {x: 100, y: 20}, 9: {x: 30, y: 80}}, {groups: ["red", "yellow"]}),
            0, {dir: up, power: 0.45})!;
        expect(late.winner).toBe(0);
    });
});

describe("robot du billard", () => {
    it("joue des parties complètes sans coup refusé", () => {
        for (let seed = 1; seed <= 4; seed++) {
            const random = seeded(seed);
            let s = billardStart(seed, random);
            let shots = 0;
            for (; shots < 300 && s.winner === null; shots++) {
                const level = s.turn === 0 ? 5 : 1 + (seed % 4);
                const next = billardPlay(s, s.turn, billardBot(s, level, random));
                if (!next) throw new Error(`coup refusé au coup ${shots}`);
                s = next;
            }
            expect(s.winner).not.toBeNull();
        }
    }, 60_000);

    it("l'Expert rentre bien plus souvent que le Débutant", () => {
        const pocketRate = (level: number) => {
            let made = 0, tried = 0;
            for (let seed = 1; seed <= 12; seed++) {
                const random = seeded(seed * 31);
                const s = table({0: {x: 50, y: 50}, 3: {x: 60 + seed * 8, y: 30 + (seed % 5) * 8}, 8: {x: 190, y: 95}, 12: {x: 20, y: 90}},
                    {groups: ["red", "yellow"]});
                const next = billardPlay(s, 0, billardBot(s, level, random))!;
                tried++;
                if (next.last!.pocketed.includes(3) && !next.last!.foul) made++;
            }
            return made / tried;
        };
        expect(pocketRate(5)).toBeGreaterThan(pocketRate(1) + 0.2);
    }, 60_000);
});

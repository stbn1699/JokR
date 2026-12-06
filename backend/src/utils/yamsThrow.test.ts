import {describe, expect, it} from "vitest";
import {faceUp, RACK_Z, rackPose, TABLE_D, TABLE_W, throwDuration, topFace} from "./yamsDice.js";
import {simulateThrow} from "./yamsThrow.js";
import {yamsPlay, yamsStart} from "./yams.js";

// hasard fixe (suite de Park-Miller)
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe("Yams : lancer des dés", () => {
    it("met la face voulue en haut, quel que soit le lacet", () => {
        for (let v = 1; v <= 6; v++) {
            const top = topFace([0, 0.5, 0, ...faceUp(v, v * 0.7)]);
            expect(top.value).toBe(v);
            expect(top.flat).toBeCloseTo(1, 5);
        }
    });

    it("donne à chaque dé la face du dessus où il s'arrête, à plat sur le tapis", () => {
        const random = seeded(7);
        for (let n = 0; n < 20; n++) {
            const kept = n % 2 ? [{i: 2, pose: rackPose(2, 5)}] : [];
            const thrown = n % 2 ? [0, 1, 3, 4] : [0, 1, 2, 3, 4];
            const {values, poses, frames} = simulateThrow(thrown, kept, random);
            expect(values).toEqual(poses.map(p => topFace(p).value));
            for (const p of poses) {
                expect(topFace(p).flat).toBeGreaterThan(0.96);
                expect(Math.abs(p[0]!)).toBeLessThan(TABLE_W / 2);
                // sur le tapis, avant la barre des dés gardés
                expect(p[2]! + 0.5).toBeLessThan(RACK_Z + 0.01);
                expect(p[2]! - 0.5).toBeGreaterThan(-TABLE_D / 2 - 0.01);
                expect(p[1]).toBeLessThan(0.7);
            }
            // la dernière image est la pose finale
            expect(frames.slice(-thrown.length * 7)).toEqual(poses.flat());
            const ms = throwDuration({id: 1, dice: thrown, frames});
            expect(ms).toBeGreaterThan(500);
            expect(ms).toBeLessThan(9000);
        }
    });

    it("lance pour de vrai dans une partie : les dés gardés ne bougent pas, le lancer est enregistré", () => {
        const random = seeded(3);
        const thrower = {random, throw: (thrown: number[], kept: { i: number; pose: number[] }[]) => simulateThrow(thrown, kept, random)};
        let s = yamsPlay(yamsStart(0, 2), 0, {roll: true}, () => 0, thrower)!;
        expect(s.throw).toMatchObject({id: 1, dice: [0, 1, 2, 3, 4]});
        expect(s.dice).toEqual(s.poses!.map(p => topFace(p).value));
        expect(s.lastMove).toBe("roll");
        s = yamsPlay(s, 0, {keep: 1}, () => 0, thrower)!;
        expect(s.lastMove).toBe("keep");
        const keptValue = s.dice[1];
        s = yamsPlay(s, 0, {roll: true}, () => 0, thrower)!;
        expect(s.throw).toMatchObject({id: 2, dice: [0, 2, 3, 4]});
        expect(s.dice[1]).toBe(keptValue);
        // le dé gardé a une place libre sur le tapis, face en haut
        expect(topFace(s.poses![1]!).value).toBe(keptValue);
        s = yamsPlay(s, 0, {score: "chance"}, () => 0, thrower)!;
        expect(s.throw).toBeNull();
        expect(s.dice).toEqual([0, 0, 0, 0, 0]);
    });
});

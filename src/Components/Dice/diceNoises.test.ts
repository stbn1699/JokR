import {describe, expect, it} from "vitest";
import {simulateThrow} from "../../../backend/src/utils/yamsThrow.ts";
import {THROW_FPS} from "../../../backend/src/utils/yamsDice.ts";
import {DICE_TAKES} from "../../Services/diceSamples.ts";
import {diceNoises} from "./diceNoises.ts";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const noises = (seed: number, dice = [0, 1, 2, 3, 4]) => {
    const {frames} = simulateThrow(dice, [], seeded(seed));
    return {list: diceNoises({id: 1, dice, frames}), frames: frames.length / 7 / dice.length};
};

describe("bruits des dés", () => {
    it("entend chaque lancer tomber sur le tapis, sans mitraille", () => {
        for (let seed = 1; seed <= 20; seed++) {
            const {list, frames} = noises(seed);
            expect(list.filter(n => n.kind === "felt").length).toBeGreaterThan(2);
            expect(list.length).toBeLessThan(frames / THROW_FPS * 25);
            expect(list.every(n => n.force > 0 && n.force <= 1 && n.frame < frames)).toBe(true);
        }
    });

    it("un dé seul ne cogne aucun autre dé", () => {
        for (let seed = 1; seed <= 10; seed++) expect(noises(seed, [2]).list.some(n => n.kind === "clack")).toBe(false);
    });

    it("ne dit rien pour des dés immobiles", () => {
        const pose = [0, 0.5, 0, 0, 0, 0, 1];
        expect(diceNoises({id: 1, dice: [0], frames: Array.from({length: 20}, () => pose).flat()})).toEqual([]);
    });

    it("a plusieurs prises de chaque bruit", () => {
        for (const takes of Object.values(DICE_TAKES)) expect(takes.length).toBeGreaterThan(2);
    });
});

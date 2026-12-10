import {describe, expect, it} from "vitest";
import {seasonXpSteps} from "./seasons.ts";

describe("seasonXpSteps", () => {
    it("remplit la barre du niveau de saison en cours (500 XP par niveau)", () => {
        expect(seasonXpSteps(500 * 4 + 100, 50)).toEqual([{level: 5, from: 100, to: 150, max: 500, levelUp: false}]);
    });

    it("passe au niveau suivant et garde le surplus", () => {
        expect(seasonXpSteps(450, 120)).toEqual([
            {level: 1, from: 450, to: 500, max: 500, levelUp: true},
            {level: 2, from: 0, to: 70, max: 500, levelUp: false},
        ]);
    });

    it("s'arrête au niveau 100, barre pleine", () => {
        expect(seasonXpSteps(500 * 98 + 480, 300)).toEqual([
            {level: 99, from: 480, to: 500, max: 500, levelUp: true},
            {level: 100, from: 500, to: 500, max: 500, levelUp: false},
        ]);
        expect(seasonXpSteps(500 * 120, 80)).toEqual([{level: 100, from: 500, to: 500, max: 500, levelUp: false}]);
    });
});

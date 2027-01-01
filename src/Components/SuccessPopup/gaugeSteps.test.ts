import {describe, expect, it} from "vitest";
import {xpSteps, xpToNextLevel} from "../../Services/leveling.ts";
import {withBase} from "./gaugeSteps.ts";

describe("withBase", () => {
    it("sans multiplicateur, tout le gain est du gain de base", () => {
        const steps = withBase(xpSteps(5, 10, 60), 60);
        expect(steps).toHaveLength(1);
        expect(steps[0]!.baseEnd).toBe(steps[0]!.to);
    });

    it("gain doublé dans le même niveau : la moitié est du bonus", () => {
        expect(withBase(xpSteps(5, 10, 60), 30)[0]).toMatchObject({from: 10, baseEnd: 40, to: 70});
    });

    it("montée de niveau : le gain de base se finit sur un niveau, le bonus continue sur le suivant", () => {
        const max = xpToNextLevel(5);
        const steps = withBase(xpSteps(5, max - 50, 80), 40);
        expect(steps[0]).toMatchObject({from: max - 50, baseEnd: max - 10, to: max, levelUp: true});
        expect(steps[1]).toMatchObject({level: 6, from: 0, baseEnd: 0, to: 30, levelUp: false});
    });
});

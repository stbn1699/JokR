import {describe, expect, it} from "vitest";
import {FIRE_TAKES} from "../../Services/fireSamples.ts";
import {ICE_TAKES} from "../../Services/iceSamples.ts";
import {PENCIL_TAKES} from "../../Services/pencilSamples.ts";
import {drawingTimes, markMs} from "./pencil.ts";
import {STRIKE_MS} from "./pencilStrokes.ts";

describe("tracé au crayon du morpion", () => {
    it("un coup simple s'arrête avec son signe", () => {
        expect(drawingTimes({seat: 0}).end).toBe(markMs(0));
        expect(drawingTimes({seat: 1}).end).toBe(markMs(1));
    });

    it("a plusieurs prises de trait et de rond, au crayon, en glace et en feu", () => {
        for (const takes of [...Object.values(PENCIL_TAKES), ...Object.values(ICE_TAKES), ...Object.values(FIRE_TAKES)]) expect(takes.length).toBeGreaterThan(1);
    });

    it("dessine dans l'ordre : le signe, la gomme, le grand signe, le trait", () => {
        const t = drawingTimes({seat: 1, rub: true, owner: 1, line: true});
        expect(t.rubAt).toBeGreaterThan(markMs(1));
        expect(t.ownerAt).toBeGreaterThan(t.rubAt);
        expect(t.strikeAt).toBeGreaterThan(t.ownerAt + markMs(1));
        expect(t.end).toBe(t.strikeAt + STRIKE_MS);
    });
});

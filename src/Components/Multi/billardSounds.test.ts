import {describe, expect, it} from "vitest";
import {simulate} from "../../../backend/src/utils/billardPhysics.ts";
import {BILLARD_TAKES} from "../../Services/billardSamples.ts";
import {sampleStart} from "../../Services/soundEngine.ts";
import {shotSounds} from "./billardSounds.ts";

const events = (balls: Parameters<typeof simulate>[0], speed: number, opening = false) =>
    shotSounds(simulate(balls, {x: 1, y: 0}, speed, 4).noises, opening);

describe("sons du billard", () => {
    it("distingue une bille touchée d'une bande", () => {
        expect(events([{x: 50, y: 40}, {x: 80, y: 40}], 200)[0]!.event).toBe("collide");
        expect(events([{x: 150, y: 40}], 200)[0]!.event).toBe("rail");
    });

    it("joue plus fort un choc plus rapide", () => {
        const force = (speed: number) => events([{x: 50, y: 40}, {x: 80, y: 40}], speed)[0]!.force;
        expect(force(500)).toBeGreaterThan(force(120));
    });

    it("fait entendre chaque bille tombée, même ensemble", () => {
        const both = shotSounds([{kind: "pocket", step: 10, speed: 50}, {kind: "pocket", step: 11, speed: 50}], false);
        expect(both).toHaveLength(2);
    });

    it("réunit les chocs presque simultanés en gardant le plus fort", () => {
        const [one, ...rest] = shotSounds([{kind: "ball", step: 10, speed: 50}, {kind: "ball", step: 12, speed: 700}], false);
        expect(rest).toHaveLength(0);
        expect(one!.force).toBe(1);
    });

    it("joue la casse seulement au premier coup, s'il est fort", () => {
        const balls = [{x: 50, y: 40}, {x: 80, y: 40}];
        expect(events(balls, 650, true)[0]!.event).toBe("break");
        expect(events(balls, 100, true)[0]!.event).toBe("collide");
        expect(events(balls, 650)[0]!.event).toBe("collide");
    });

    it("ne garde pas les bruits quand rien n'est animé (serveur, robots)", () => {
        expect(simulate([{x: 50, y: 40}, {x: 80, y: 40}], {x: 1, y: 0}, 300).noises).toHaveLength(0);
    });

    it("a des prises pour chaque bruit, et saute le silence du début", () => {
        for (const takes of Object.values(BILLARD_TAKES)) expect(takes.length).toBeGreaterThan(0);
        expect(sampleStart(new Float32Array([0, 0, 0, 0, 1, 0]), 100)).toBeCloseTo(0.039);
    });
});

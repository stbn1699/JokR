import {RACK_Z, TABLE_D, TABLE_W, THROW_FPS, type YamsThrow} from "../../../backend/src/utils/yamsDice.ts";

/** Un choc du lancer, à l'image `frame` ; force de 0 à 1. */
export type DiceNoise = { kind: "felt" | "wood" | "clack"; frame: number; force: number };

// gravité de la simulation (yamsThrow.ts), par image
const FALL = 40 / THROW_FPS;
// changements de vitesse sous lesquels on n'entend rien, et celui d'un choc à pleine force
const QUIET = 2.2, FULL = 17;
// images pendant lesquelles deux chocs de même sorte n'en font qu'un
const MERGE = 1;
// centre d'un dé qui touche une bande : un demi-côté, plus s'il est de biais
const REACH = 1;

/**
 * Chocs d'un lancer, retrouvés dans sa trajectoire enregistrée : la vitesse d'un dé change d'un coup quand il touche le
 * tapis (vers le haut), une bande ou un autre dé (de côté).
 */
export function diceNoises({dice, frames}: YamsThrow): DiceNoise[] {
    const count = dice.length, total = count ? frames.length / 7 / count : 0;
    const at = (f: number, k: number, axis: number) => frames[(f * count + k) * 7 + axis]!;
    const speed = (f: number, k: number, axis: number) => (at(f + 1, k, axis) - at(f, k, axis)) * THROW_FPS;
    const noises: DiceNoise[] = [];
    const last: Partial<Record<DiceNoise["kind"], DiceNoise>> = {};
    const add = (kind: DiceNoise["kind"], frame: number, jump: number) => {
        if (jump < QUIET) return;
        const force = Math.min(1, jump / FULL) ** 0.8, previous = last[kind];
        if (previous && frame - previous.frame <= MERGE) {
            previous.force = Math.max(previous.force, force);
            return;
        }
        noises.push(last[kind] = {kind, frame, force});
    };
    for (let f = 1; f < total - 1; f++) {
        for (let k = 0; k < count; k++) {
            const [x, y, z] = [at(f, k, 0), at(f, k, 1), at(f, k, 2)];
            const [dx, dy, dz] = [0, 1, 2].map(axis => speed(f, k, axis) - speed(f - 1, k, axis)) as [number, number, number];
            if (y < 1.3) add("felt", f, dy + FALL);
            const side = Math.abs(x) > TABLE_W / 2 - REACH, end = z < -TABLE_D / 2 + REACH || z > RACK_Z - REACH;
            const near = dice.some((_, j) => j !== k && Math.hypot(at(f, j, 0) - x, at(f, j, 1) - y, at(f, j, 2) - z) < 1.6);
            if (side && dx * x < 0) add("wood", f, Math.abs(dx));
            else if (end && dz * (z < 0 ? -1 : 1) < 0) add("wood", f, Math.abs(dz));
            else if (near) add("clack", f, Math.hypot(dx, dz));
        }
    }
    return noises;
}

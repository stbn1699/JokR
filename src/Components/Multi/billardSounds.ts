import {MAX_SPEED, type ShotNoise} from "../../../backend/src/utils/billardPhysics.ts";

/** Son à jouer pendant l'animation d'un coup, à l'étape `step` de la simulation ; force de 0 à 1. */
export type ShotSound = { event: "collide" | "rail" | "pocket" | "break"; step: number; force: number };

const EVENTS = {ball: "collide", rail: "rail", pocket: "pocket"} as const;
// étapes (480 par seconde) pendant lesquelles deux bruits de même sorte n'en font qu'un
const MERGE_STEPS = 10;
// vitesse sous laquelle un choc ne s'entend pas
const SILENT = 4;
// force du premier choc à partir de laquelle la casse sonne comme une vraie casse
const BREAK_FORCE = 0.55;

// L'oreille suit mal les petites vitesses : une racine garde les chocs doux audibles
const forceOf = (speed: number) => Math.min(1, (speed / MAX_SPEED) ** 0.6);

/**
 * Sons d'un coup, d'après les bruits de la simulation. Les chocs presque simultanés (paquet, bille coincée contre une
 * bande) sont réunis en un seul, le plus fort ; toutes les billes tombées s'entendent. `opening` : premier coup de la
 * partie, dont le premier choc est joué comme une casse s'il est assez fort.
 */
export function shotSounds(noises: readonly ShotNoise[], opening: boolean): ShotSound[] {
    const sounds: ShotSound[] = [];
    const last: Partial<Record<ShotNoise["kind"], ShotSound>> = {};
    for (const {kind, step, speed} of noises) {
        if (kind !== "pocket" && speed < SILENT) continue;
        const force = forceOf(speed);
        const previous = last[kind];
        if (kind !== "pocket" && previous && step - previous.step <= MERGE_STEPS) {
            previous.force = Math.max(previous.force, force);
            continue;
        }
        const sound: ShotSound = {event: EVENTS[kind], step, force};
        last[kind] = sound;
        sounds.push(sound);
    }
    const first = sounds.find(s => s.event === "collide");
    if (opening && first && first.force >= BREAK_FORCE) first.event = "break";
    return sounds;
}

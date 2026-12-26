import {loadDiscSamples} from "./discSamples.ts";
import type {DiscMaterial} from "./discStyles.ts";
import {loadFireSamples} from "./fireSamples.ts";
import {loadIceSamples} from "./iceSamples.ts";
import type {GameEvent} from "./soundKits.ts";

/** Sons des jetons du quatre en ligne selon leur matière : la chute, le retrait par le dessous, la grille vidée. */
export const DISC_SOUNDS: Record<DiscMaterial, { drop: GameEvent; eject: GameEvent; release: GameEvent; load: () => void }> = {
    classic: {drop: "drop", eject: "eject", release: "release", load: () => undefined},
    ice: {drop: "iceDrop", eject: "iceEject", release: "iceRelease", load: () => {
        loadIceSamples();
        loadDiscSamples();
    }},
    fire: {drop: "fireDrop", eject: "fireEject", release: "fireRelease", load: loadFireSamples},
    metal: {drop: "metalDrop", eject: "metalEject", release: "metalRelease", load: loadDiscSamples},
    biscuit: {drop: "biscuitDrop", eject: "biscuitEject", release: "biscuitRelease", load: loadDiscSamples},
    gem: {drop: "gemDrop", eject: "gemEject", release: "gemRelease", load: loadDiscSamples},
};

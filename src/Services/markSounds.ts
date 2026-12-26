import {loadFireSamples} from "./fireSamples.ts";
import {loadIceSamples} from "./iceSamples.ts";
import type {MarkMaterial} from "./markStyles.ts";
import {loadPencilSamples} from "./pencilSamples.ts";
import type {GameEvent} from "./soundKits.ts";

/** Sons des signes du morpion selon leur matière : la croix et le rond, le trait final, l'ancien signe qui part (éphémère). */
export const MARK_SOUNDS: Record<MarkMaterial, { marks: [GameEvent, GameEvent]; strike: GameEvent; erase: GameEvent; load: () => void }> = {
    pencil: {marks: ["cross", "circle"], strike: "strike", erase: "rub", load: loadPencilSamples},
    ice: {marks: ["iceCross", "iceCircle"], strike: "iceStrike", erase: "iceMelt", load: loadIceSamples},
    fire: {marks: ["fireCross", "fireCircle"], strike: "fireStrike", erase: "fireOut", load: loadFireSamples},
};

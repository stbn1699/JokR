import type {MorpionState} from "../morpion.js";
import type {UltimeState} from "../morpionUltime.js";
import type {QuatreState} from "../quatreEnLigne.js";
import type {YamsState} from "../yams.js";
import type {PresidentState} from "../president.js";
import {morpionBot, quatreBot, ultimeBot} from "./duels.js";
import {yamsBot} from "./yams.js";
import {presidentBot} from "./president.js";
import type {Random} from "./levels.js";

// Coup d'un robot de niveau `level` (1 à 5) dans la partie `state` (c'est son tour) ; le serveur le joue comme un autre
export const BOTS = {
    morpion: (s: MorpionState, level: number, random: Random) => morpionBot(s, level, random),
    ultime: (s: UltimeState, level: number, random: Random) => ultimeBot(s, level, random),
    quatre: (s: QuatreState, level: number, random: Random) => quatreBot(s, level, random),
    yams: (s: YamsState, level: number, random: Random) => yamsBot(s, level, random),
    president: (s: PresidentState, level: number, random: Random) => presidentBot(s, level, random),
};

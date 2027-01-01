import type {MorpionState} from "../morpion.js";
import type {UltimeState} from "../morpionUltime.js";
import type {QuatreState} from "../quatreEnLigne.js";
import type {YamsState} from "../yams.js";
import type {BillardState} from "../billard.js";
import type {ChromoState} from "../chromo.js";
import {morpionBot, quatreBot, ultimeBot} from "./duels.js";
import {yamsBot} from "./yams.js";
import {billardBot} from "./billard.js";
import {chromoBot} from "./chromo.js";
import {footBot} from "./foot.js";
import type {FootState} from "../foot.js";
import {pokerBot} from "./poker.js";
import type {PokerTableState} from "../pokerTable.js";
import type {Random} from "./levels.js";

// Coup d'un robot de niveau `level` (1 à 5) dans la partie `state` (c'est son tour) ; le serveur le joue comme un autre
export const BOTS = {
    morpion: (s: MorpionState, level: number, random: Random) => morpionBot(s, level, random),
    ultime: (s: UltimeState, level: number, random: Random) => ultimeBot(s, level, random),
    quatre: (s: QuatreState, level: number, random: Random) => quatreBot(s, level, random),
    yams: (s: YamsState, level: number, random: Random) => yamsBot(s, level, random),
    chromo: (s: ChromoState, level: number, random: Random) => chromoBot(s, level, random),
    billard: (s: BillardState, level: number, random: Random) => billardBot(s, level, random),
    foot: (s: FootState, level: number, random: Random) => footBot(s, level, random),
    poker: (s: PokerTableState, level: number, random: Random) => pokerBot(s, level, random),
};

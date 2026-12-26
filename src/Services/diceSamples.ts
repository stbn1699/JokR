import {loadSamples} from "./soundEngine.ts";

/*
 * Vrais dés, pour le Yams : chocs sur la feutrine, sur le bois et entre dés, et dés secoués, tirés d'enregistrements CC0
 * de Freesound (auteurs : voir Components/Credits/credits.ts). Même principe que billardSamples.ts : plusieurs prises,
 * chargées à l'ouverture d'une table ; tant qu'elles manquent, soundKits.ts joue des sons synthétisés.
 */

const FILES = import.meta.glob<string>("../assets/des/*.mp3", {eager: true, query: "?url&no-inline", import: "default"});
// « ../assets/des/diefelt1.mp3 » → « diefelt1 »
const URLS = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url]));

const takes = (family: string) => Object.keys(URLS).filter(name => name.replace(/\d+$/, "") === family);

export const DICE_TAKES = {felt: takes("diefelt"), wood: takes("diewood"), clack: takes("dieclack"), shake: takes("dieshake")};

export const loadDiceSamples = () => loadSamples(URLS);

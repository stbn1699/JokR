import {loadSamples} from "./soundEngine.ts";

/*
 * Vrai crayon sur du papier, pour le morpion et le morpion ultime : traits et ronds tirés d'enregistrements CC0 de
 * Freesound (auteurs : voir Components/Credits/credits.ts). Même principe que billardSamples.ts : plusieurs prises,
 * chargées à l'ouverture d'un plateau ; tant qu'elles manquent, soundKits.ts joue un grattement synthétisé.
 */

const FILES = import.meta.glob<string>("../assets/crayon/*.mp3", {eager: true, query: "?url&no-inline", import: "default"});
// « ../assets/crayon/stroke1.mp3 » → « stroke1 »
const URLS = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url]));

const takes = (family: string) => Object.keys(URLS).filter(name => name.replace(/\d+$/, "") === family);

export const PENCIL_TAKES = {stroke: takes("stroke"), circle: takes("circle")};

export const loadPencilSamples = () => loadSamples(URLS);

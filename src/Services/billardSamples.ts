import {loadSamples} from "./soundEngine.ts";

/*
 * Vrais sons de billard : extraits courts d'enregistrements CC0 de Freesound (auteurs : voir Components/Credits/credits.ts),
 * découpés, ramenés au même niveau et raccourcis en fondu. Plusieurs prises par bruit, pour ne pas toujours entendre la même.
 * Chargés à l'ouverture d'une table de billard ; tant qu'ils manquent, soundKits.ts joue les sons synthétisés.
 */

const FILES = import.meta.glob<string>("../assets/billard/*.mp3", {eager: true, query: "?url&no-inline", import: "default"});
// « ../assets/billard/cue1.mp3 » → « cue1 »
const URLS = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url]));

const takes = (family: string) => Object.keys(URLS).filter(name => name.replace(/\d+$/, "") === family);

export const BILLARD_TAKES = {
    cue: takes("cue"), ball: takes("ball"), rail: takes("rail"), pocket: takes("pocket"), break: takes("break"),
};

export const loadBillardSamples = () => loadSamples(URLS);

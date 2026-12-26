import {loadSamples} from "./soundEngine.ts";

/*
 * Pièces, biscuits et cristal, pour les jetons du quatre en ligne, tirés d'enregistrements CC0 de Freesound (auteurs :
 * voir Components/Credits/credits.ts). Même principe que pencilSamples.ts ; les prises ne sont chargées que si quelqu'un
 * joue avec ces jetons.
 */

const FILES = import.meta.glob<string>("../assets/palets/*.mp3", {eager: true, query: "?url&no-inline", import: "default"});
const URLS = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url]));

const takes = (family: string) => Object.keys(URLS).filter(name => name.replace(/\d+$/, "") === family);

export const DISC_TAKES = {coin: takes("coin"), crunch: takes("crunch"), crystal: takes("crystal"), icecube: takes("icecube")};

export const loadDiscSamples = () => loadSamples(URLS);

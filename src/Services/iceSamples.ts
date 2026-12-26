import {loadSamples} from "./soundEngine.ts";

/*
 * Vraie glace, pour les signes de glace du morpion : glace sculptée, patins, craquements et stalactites, tirés
 * d'enregistrements CC0 de Freesound (auteurs : voir Components/Credits/credits.ts). Même principe que
 * pencilSamples.ts ; les prises ne sont chargées que si quelqu'un joue avec la glace.
 */

const FILES = import.meta.glob<string>("../assets/glace/*.mp3", {eager: true, query: "?url&no-inline", import: "default"});
const URLS = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url]));

const takes = (family: string) => Object.keys(URLS).filter(name => name.replace(/\d+$/, "") === `ice${family}`);

export const ICE_TAKES = {stroke: takes("stroke"), circle: takes("circle"), crack: takes("crack"), shatter: takes("shatter")};

export const loadIceSamples = () => loadSamples(URLS);

import {loadSamples} from "./soundEngine.ts";

/*
 * Vrai feu, pour les signes de feu du morpion : allumettes, torche agitée, souffles de flammes et crépitements, tirés
 * d'enregistrements CC0 de Freesound (auteurs : voir Components/Credits/credits.ts). Même principe que
 * pencilSamples.ts ; les prises ne sont chargées que si quelqu'un joue avec le feu.
 */

const FILES = import.meta.glob<string>("../assets/feu/*.mp3", {eager: true, query: "?url&no-inline", import: "default"});
const URLS = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url]));

const takes = (family: string) => Object.keys(URLS).filter(name => name.replace(/\d+$/, "") === `fire${family}`);

export const FIRE_TAKES = {stroke: takes("stroke"), circle: takes("circle"), crackle: takes("crackle"), flare: takes("flare")};

export const loadFireSamples = () => loadSamples(URLS);

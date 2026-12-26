import {loadSamples} from "./soundEngine.ts";

/*
 * Vraies cartes à jouer, pour Chromo : cartes qui se posent, qui glissent, qu'on retourne, et paquet mélangé. Que des
 * prises douces : pas de choc de table (une carte plaquée sur du bois sonne comme une pièce d'échecs), des attaques
 * progressives et peu d'aigus (sinon c'est sec). Tirées d'enregistrements
 * CC0 de Freesound (auteurs : voir Components/Credits/credits.ts). Même principe que billardSamples.ts : plusieurs prises,
 * chargées à l'ouverture d'une table ; tant qu'elles manquent, soundKits.ts joue des sons synthétisés.
 */

const FILES = import.meta.glob<string>("../assets/cartes/*.mp3", {eager: true, query: "?url&no-inline", import: "default"});
// « ../assets/cartes/cardplace1.mp3 » → « cardplace1 »
const URLS = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, -4), url]));

const takes = (family: string) => Object.keys(URLS).filter(name => name.replace(/\d+$/, "") === family);

export const CARD_TAKES = {place: takes("cardplace"), slide: takes("cardslide"), flip: takes("cardflip"), shuffle: takes("cardshuffle")};

export const loadCardSamples = () => loadSamples(URLS);

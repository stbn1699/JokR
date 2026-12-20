/**
 * Écran trop petit pour le site : fenêtre de moins de 1000px de large (téléphone, petite fenêtre, gros zoom),
 * ou appareil tactile sans souris (téléphone, tablette). Le site est alors remplacé par l'écran « petit écran ».
 * Au-dessus, la mise en page de 1920px est réduite à la taille de la fenêtre (voir index.css).
 */

import {useSyncExternalStore} from "react";

const NARROW = "(max-width: 999px)";
const TOUCH_ONLY = "(hover: none) and (pointer: coarse)";
const QUERY = `${NARROW}, ${TOUCH_ONLY}`;

const subscribe = (onChange: () => void) => {
    const query = window.matchMedia(QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
};

export const useSmallScreen = () =>
    useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);

/** Appareil tactile sans souris : téléphone ou tablette (sinon, un ordinateur dont la fenêtre est trop petite) */
export const isTouchOnly = () => window.matchMedia(TOUCH_ONLY).matches;

// ---------- mise en page téléphone ----------

const MOBILE = `${NARROW} and ${TOUCH_ONLY}`;

const subscribeMobile = (onChange: () => void) => {
    const query = window.matchMedia(MOBILE);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
};

/**
 * Mise en page téléphone (appli installée, ou pages ouvertes sur téléphone comme la connexion) : écran étroit et
 * tactile. Barre des catégories en bas de l'écran, header sur une ligne (voir Header et BottomNav).
 * Un ordinateur garde toujours la mise en page du site, même dans une fenêtre étroite.
 */
export const useMobileLayout = () =>
    useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE).matches, () => false);

const subscribeNarrow = (onChange: () => void) => {
    const query = window.matchMedia(NARROW);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
};

/** Écran étroit, tactile ou non : pour un composant qui change de forme en même temps que les styles (max-width: 999px) */
export const useNarrowScreen = () =>
    useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false);

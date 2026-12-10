/**
 * Partie en cours hors des pages de jeu (ex. une partie dans un salon multijoueur, à la même adresse que le salon
 * d'attente) : le composant du jeu le signale avec useGameFocus(true), et le header du site se cache tant qu'au moins
 * une partie est en cours (useGameFocusActive). Les pages de jeu, elles, sont reconnues à leur adresse (gameExit).
 */

import {useEffect, useSyncExternalStore} from "react";

let active = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

/** Signale une partie en cours tant que `playing` est vrai (et que le composant est affiché). */
export function useGameFocus(playing: boolean) {
    useEffect(() => {
        if (!playing) return;
        active++;
        notify();
        return () => {
            active--;
            notify();
        };
    }, [playing]);
}

/** Une partie est-elle en cours (header à cacher) ? */
export function useGameFocusActive(): boolean {
    return useSyncExternalStore(subscribe, () => active > 0, () => false);
}

/**
 * Header qui s'efface au défilement : caché quand on descend dans la page, de retour dès qu'on remonte.
 * Il part dès le premier vrai mouvement vers le bas. Toujours visible tout en haut de la page, et tant qu'une fenêtre (visite guidée, popup…) est ouverte.
 * Un défilement lancé par le code (scrollWithoutHidingHeader) ne le cache pas : ce n'est pas le joueur qui bouge.
 */

import {useEffect, useState} from "react";

// en deçà, un petit mouvement (tremblement du doigt, rebond en bas de page) ne change rien
const THRESHOLD = 8;

// Défilement automatique en cours : jusqu'à sa fin (scrollend), au plus tard après MAX_AUTO_MS, ou dès que le
// joueur reprend la main (molette, doigt, clavier)
const MAX_AUTO_MS = 1500;
let autoUntil = 0;
const endAuto = () => {
    autoUntil = 0;
};
if (typeof window !== "undefined") {
    for (const ev of ["scrollend", "wheel", "touchstart", "keydown"]) {
        window.addEventListener(ev, endAuto, {passive: true});
    }
}

/** Défile la page (scrollTo, scrollIntoView…) sans cacher le header. */
export function scrollWithoutHidingHeader(scroll: () => void) {
    autoUntil = performance.now() + MAX_AUTO_MS;
    scroll();
}

export function useHideOnScroll(enabled: boolean, resetKey: string): boolean {
    // caché pour quelle page : en changeant de page, le header réapparaît
    const [hiddenOn, setHiddenOn] = useState<string | null>(null);

    useEffect(() => {
        if (!enabled) return;
        const setHidden = (hidden: boolean) => setHiddenOn(hidden ? resetKey : null);
        let last = window.scrollY;
        const onScroll = () => {
            const y = window.scrollY;
            if (y <= 0 || document.querySelector("[aria-modal='true']")) {
                setHidden(false);
                last = y;
                return;
            }
            // défilement du code : on suit la position sans toucher au header
            if (performance.now() < autoUntil) {
                last = y;
                return;
            }
            if (Math.abs(y - last) < THRESHOLD) return;
            setHidden(y > last);
            last = y;
        };
        window.addEventListener("scroll", onScroll, {passive: true});
        return () => window.removeEventListener("scroll", onScroll);
    }, [enabled, resetKey]);

    return enabled && hiddenOn === resetKey;
}

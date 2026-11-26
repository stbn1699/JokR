import type {MouseEvent} from "react";

/*
 * Cases de grille en <button> (Tectonic, Binero, Rikudo) : la case sélectionnée est celle qui a le focus.
 * Safari (iPhone, iPad, Mac) ne donne jamais le focus à un bouton touché ou cliqué, contrairement à Chrome
 * et Firefox : sans ces deux gestionnaires, aucune case ne se sélectionne sur iPhone.
 */

/** mousedown : une case qui a déjà le focus le garde (Safari le lui retirerait le temps du clic) */
export const keepFocusOnTap = (e: MouseEvent<HTMLElement>) => {
    if (document.activeElement === e.currentTarget) e.preventDefault();
};

/** click : la case touchée prend le focus (rien à faire hors Safari, où elle l'a déjà) */
export const focusOnTap = (e: MouseEvent<HTMLElement>) => {
    if (document.activeElement !== e.currentTarget) e.currentTarget.focus({preventScroll: true});
};

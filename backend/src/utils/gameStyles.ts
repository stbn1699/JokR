/*
 * Styles des jeux : les dés du Yams, les signes du morpion et les jetons du quatre en ligne. Leur aspect est côté site
 * (src/Services/diceSkins.ts, markStyles.ts et discStyles.ts), avec les mêmes identifiants « <préfixe>-<nom> ». Le style « classique » est offert ; `slugs` : ceux
 * qu'on achète dans la boutique ; d'autres se gagnent dans un passe de saison (seasons.ts). Tout le salon les voit : les
 * dés du joueur dont c'est le tour, les signes et les jetons de chaque joueur.
 * (Les tapis du Yams et les styles du billard ont été retirés le 2026-12-26 ; les colonnes yams_felt et pool_* de users
 * ne servent plus. Module sans dépendance : le site l'importe aussi.)
 */

export type StyleKind = "dice-skin" | "mark-style" | "disc-style";

export type StyleSort = { prefix: string; price: number; slugs: readonly string[] };

export const GAME_STYLES: Record<StyleKind, StyleSort> = {
    "dice-skin": {prefix: "dice", price: 50_000, slugs: []},
    "mark-style": {prefix: "signes", price: 50_000, slugs: ["glace", "feu"]},
    "disc-style": {prefix: "palets", price: 50_000, slugs: ["glace", "feu", "metal", "biscuit", "gemme"]},
};

export const STYLE_KINDS = Object.keys(GAME_STYLES) as StyleKind[];

export const styleId = (kind: StyleKind, slug: string) => `${GAME_STYLES[kind].prefix}-${slug}`;

// le style offert de chaque sorte
export const defaultStyleId = (kind: StyleKind) => styleId(kind, "classique");

// les styles à acheter d'une sorte
export const styleIds = (kind: StyleKind) => GAME_STYLES[kind].slugs.map(slug => styleId(kind, slug));

export const isStyleKind = (kind: unknown): kind is StyleKind => typeof kind === "string" && kind in GAME_STYLES;

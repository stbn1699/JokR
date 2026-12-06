/*
 * Styles des jeux, vendus dans la boutique : dés et tapis du Yams, tapis, billes et queue du billard. Leur aspect est
 * côté site (src/Services/gameStyles.ts et les catalogues de chaque sorte), avec les mêmes identifiants
 * « <préfixe>-<nom> ». Le style « classique » de chaque sorte est offert ; les autres sont au même prix.
 * On voit ses propres tapis et billes ; les dés et la queue sont ceux du joueur dont c'est le tour.
 * (Module sans dépendance : le site l'importe aussi.)
 */

export type StyleKind = "dice-skin" | "yams-felt" | "pool-table" | "pool-balls" | "pool-cue";

export type StyleSort = { prefix: string; price: number; slugs: readonly string[] };

export const GAME_STYLES: Record<StyleKind, StyleSort> = {
    "dice-skin": {prefix: "dice", price: 40, slugs: ["ebene", "rubis", "marbre", "bois", "or", "jade", "glace", "neon", "lave", "galaxie", "bonbon"]},
    "yams-felt": {prefix: "yams-tapis", price: 50, slugs: ["casino", "royal", "velours", "cuir", "ardoise", "sable", "menthe", "nuit"]},
    "pool-table": {prefix: "billard-tapis", price: 60, slugs: ["tournoi", "bordeaux", "noir", "violet", "erable", "or", "glace"]},
    "pool-balls": {prefix: "billard-billes", price: 50, slugs: ["pastel", "neon", "retro", "bijoux", "bonbon", "chrome"]},
    "pool-cue": {prefix: "billard-queue", price: 40, slugs: ["ebene", "carbone", "erable", "rouge", "neon", "or", "dragon"]},
};

export const STYLE_KINDS = Object.keys(GAME_STYLES) as StyleKind[];

export const styleId = (kind: StyleKind, slug: string) => `${GAME_STYLES[kind].prefix}-${slug}`;

// le style offert de chaque sorte
export const defaultStyleId = (kind: StyleKind) => styleId(kind, "classique");

// les styles à acheter d'une sorte
export const styleIds = (kind: StyleKind) => GAME_STYLES[kind].slugs.map(slug => styleId(kind, slug));

export const isStyleKind = (kind: unknown): kind is StyleKind => typeof kind === "string" && kind in GAME_STYLES;

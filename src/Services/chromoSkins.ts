import {CHROMO_COLORS, chromoCard, chromoFace} from "../../backend/src/utils/chromo.ts";

/*
 * Skins des cartes de Chromo : un dossier de SVG par skin, `public/chromo/<dossier>/`, à retoucher à la main.
 * Fichiers d'un skin (59) :
 * - les faces `<couleur>-<valeur>.svg` (couleur : violet, orange, turquoise, rose ; valeur : 0 à 9, plus2, demitour,
 *   saute), `cameleon.svg`, `cameleon4.svg` (voir chromoFace) ;
 * - le dos `dos.svg` ;
 * - les pastilles `couleur-<couleur>.svg` (choix de couleur d'un Caméléon, couleur en cours).
 * Les couleurs sont dessinées dans les fichiers : un skin peut tout changer. Seul `color` ci-dessous (halo de la couleur
 * en cours) est donné au code.
 * Plus tard : skins vendus dans la boutique, choisis par le chef du salon parmi les siens (voir la note « JokR – Chromo »).
 * Pour l'instant, un seul skin : le classique.
 */

export type ChromoSkin = {
    id: string;
    name: string;
    folder: string;
    // teinte de chaque couleur du jeu dans ce skin (halo autour de la défausse), dans l'ordre de CHROMO_COLORS
    colors: [string, string, string, string];
};

export const CHROMO_SKINS: ChromoSkin[] = [
    {id: "classique", name: "Classique", folder: "classique", colors: ["#8b5cf6", "#f97316", "#14b8a6", "#ec4899"]},
];

export const DEFAULT_CHROMO_SKIN = CHROMO_SKINS[0]!;

export const chromoSkin = (id: string | null | undefined) => CHROMO_SKINS.find(s => s.id === id) ?? DEFAULT_CHROMO_SKIN;

const url = (skin: ChromoSkin, file: string) => `/chromo/${skin.folder}/${file}.svg`;

export const chromoCardUrl = (skin: ChromoSkin, card: number) => url(skin, chromoFace(card));
export const chromoBackUrl = (skin: ChromoSkin) => url(skin, "dos");
export const chromoColorUrl = (skin: ChromoSkin, color: number) => url(skin, `couleur-${CHROMO_COLORS[color]}`);

// Noms des couleurs, pour les textes et l'accessibilité
export const CHROMO_COLOR_NAMES = ["violet", "orange", "turquoise", "rose"];

const KIND_NAMES: Record<string, string> = {plus2: "+2", demitour: "Demi-tour", saute: "Saute", cameleon: "Caméléon", cameleon4: "Caméléon +4"};

// Nom d'une carte : « 7 violet », « +2 rose », « Caméléon +4 »
export function chromoCardName(card: number): string {
    const {color, kind} = chromoCard(card);
    const name = typeof kind === "number" ? String(kind) : KIND_NAMES[kind]!;
    return color === null ? name : `${name} ${CHROMO_COLOR_NAMES[color]}`;
}

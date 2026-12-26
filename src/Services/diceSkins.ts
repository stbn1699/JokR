import {useMyStyle} from "./gameStyles.ts";

/*
 * Dés du Yams : les couleurs des faces et des points de chaque dé (mêmes identifiants que
 * backend/src/utils/gameStyles.ts). Les classiques sont offerts, les autres se gagnent dans un passe de saison : aucun
 * n'est en vente. Au Yams, on voit les dés du joueur dont c'est le tour.
 * Les dés choisis par le joueur : voir gameStyles.ts.
 */

export const DEFAULT_DICE_ID = "dice-classique";

export type DiceSkin = {
    id: string;
    slug: string;
    name: string;
    description: string;
    free: boolean;
    // dés d'un passe de saison : ils se gagnent, ils ne s'achètent pas
    season?: boolean;
    // fond d'une face (CSS), couleur de l'intérieur du dé (vue aux coins arrondis)
    face: string;
    core: string;
    // points : fond (CSS), ou une couleur par point (bonbons) ; `one` : le point du 1 ; `glow` : halo des points
    pip: string;
    pips?: string[];
    one?: string;
    glow?: string;
    // liseré des faces
    rim?: string;
    // rendu 3D (voir Components/Dice/diceLook.ts) : dégradé de la face, motif, couleur des points, matière
    look: DiceLook;
};

export type DiceLook = {
    light: string;
    dark: string;
    pattern?: "marble" | "wood" | "stars" | "lava";
    pip: string;
    roughness: number;
    metalness?: number;
    // translucide (0 à 1)
    opacity?: number;
    // points qui brillent dans le noir
    glow?: boolean;
};

const SKINS: Omit<DiceSkin, "id">[] = [
    {
        slug: "classique", look: {light: "#ffffff", dark: "#e7e5e4", pip: "#1c1917", roughness: 0.35}, name: "Classiques", description: "Le dé blanc de toujours, avec son 1 rouge.", free: true,
        face: "linear-gradient(145deg, #ffffff, #e7e5e4)", core: "#d6d3d1", pip: "#1c1917", one: "#b91c1c",
    },
];

// Dés des passes de saison (backend/src/utils/seasons.ts)
SKINS.push({
    slug: "hiver", look: {light: "#f8fafc", dark: "#bfdbfe", pattern: "stars", pip: "#1e3a8a", roughness: 0.55, opacity: 0.92},
    name: "Dés givrés", description: "Recouverts de givre, avec des éclats de glace. Gagnés dans le passe de saison Hiver.", free: false, season: true,
    face: "radial-gradient(circle at 30% 25%, #ffffff, transparent 45%), radial-gradient(circle at 75% 80%, rgba(191, 219, 254, 0.9), transparent 50%), linear-gradient(145deg, #f8fafc, #bfdbfe)",
    core: "rgba(147, 197, 253, 0.6)", pip: "#1e3a8a", rim: "rgba(255, 255, 255, 0.95)",
});

export const DICE_SKINS: DiceSkin[] = SKINS.map(s => ({...s, id: `dice-${s.slug}`}));

export const DEFAULT_DICE: DiceSkin = DICE_SKINS[0]!;

// Dés d'un identifiant (inconnu ou null : les dés classiques)
export const diceSkin = (id: string | null | undefined): DiceSkin => DICE_SKINS.find(s => s.id === id) ?? DEFAULT_DICE;

export const findDiceSkin = (id: string | null | undefined) => DICE_SKINS.find(s => s.id === id);

// mes dés
export const useMyDiceSkin = () => useMyStyle("dice-skin");

import {GAME_STYLES} from "../../backend/src/utils/gameStyles.ts";
import {useMyStyle} from "./gameStyles.ts";

/*
 * Dés du Yams de la boutique : les couleurs des faces et des points de chaque dé (mêmes identifiants et prix que
 * backend/src/utils/gameStyles.ts). Les dés classiques sont offerts. Au Yams, on voit les dés du joueur dont c'est le tour.
 * Les dés choisis par le joueur : voir gameStyles.ts.
 */

export const DICE_PRICE = GAME_STYLES["dice-skin"].price;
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
    {
        slug: "ebene", look: {light: "#3a3330", dark: "#0c0a09", pip: "#f59e0b", roughness: 0.45}, name: "Ébène", description: "Bois noir et points dorés.", free: false,
        face: "linear-gradient(145deg, #3a3330, #0c0a09)", core: "#0c0a09",
        pip: "radial-gradient(circle at 35% 35%, #fef3c7, #f59e0b 55%, #92400e)", rim: "rgba(251, 191, 36, 0.35)",
    },
    {
        slug: "rubis", look: {light: "#f87171", dark: "#991b1b", pip: "#fef2f2", roughness: 0.12, opacity: 0.88}, name: "Rubis", description: "Le dé rouge translucide des tables de casino.", free: false,
        face: "linear-gradient(145deg, rgba(248, 113, 113, 0.95), rgba(153, 27, 27, 0.95))", core: "#7f1d1d", pip: "#fef2f2",
    },
    {
        slug: "marbre", look: {light: "#fafaf9", dark: "#d6d3d1", pattern: "marble", pip: "#44403c", roughness: 0.2}, name: "Marbre", description: "Marbre blanc veiné de gris.", free: false,
        face: "linear-gradient(115deg, transparent 38%, rgba(87, 83, 78, 0.35) 41%, transparent 44%), "
            + "linear-gradient(35deg, transparent 58%, rgba(87, 83, 78, 0.25) 60%, transparent 63%), "
            + "linear-gradient(160deg, transparent 20%, rgba(87, 83, 78, 0.18) 22%, transparent 25%), "
            + "linear-gradient(145deg, #fafaf9, #d6d3d1)",
        core: "#a8a29e", pip: "#44403c",
    },
    {
        slug: "bois", look: {light: "#d19a5b", dark: "#7c4a1e", pattern: "wood", pip: "#2b1406", roughness: 0.75}, name: "Bois", description: "Taillé dans le chêne, points brûlés.", free: false,
        face: "repeating-linear-gradient(100deg, rgba(0, 0, 0, 0.09) 0 3px, transparent 3px 9px), linear-gradient(145deg, #d19a5b, #7c4a1e)",
        core: "#6b3a14", pip: "#2b1406",
    },
    {
        slug: "or", look: {light: "#fde68a", dark: "#b45309", pip: "#451a03", roughness: 0.28, metalness: 0.9}, name: "Or", description: "Tout en or, pour les grands gagnants.", free: false,
        face: "linear-gradient(145deg, #fef9c3, #fbbf24 40%, #b45309 90%)", core: "#92400e", pip: "#451a03",
        rim: "rgba(254, 243, 199, 0.7)",
    },
    {
        slug: "jade", look: {light: "#34d399", dark: "#065f46", pip: "#ecfdf5", roughness: 0.18}, name: "Jade", description: "Pierre verte polie, points nacrés.", free: false,
        face: "radial-gradient(circle at 28% 25%, rgba(255, 255, 255, 0.4), transparent 45%), linear-gradient(145deg, #34d399, #065f46)",
        core: "#064e3b", pip: "radial-gradient(circle at 35% 35%, #ffffff, #d1fae5)",
    },
    {
        slug: "glace", look: {light: "#e0f2fe", dark: "#7dd3fc", pip: "#075985", roughness: 0.08, opacity: 0.72}, name: "Glace", description: "Un cube de glace qui laisse passer la lumière.", free: false,
        face: "radial-gradient(circle at 25% 20%, rgba(255, 255, 255, 0.85), transparent 40%), linear-gradient(145deg, rgba(224, 242, 254, 0.9), rgba(56, 189, 248, 0.55))",
        core: "rgba(14, 116, 144, 0.45)", pip: "#075985", rim: "rgba(255, 255, 255, 0.8)",
    },
    {
        slug: "neon", look: {light: "#1e1b4b", dark: "#020617", pip: "#22d3ee", roughness: 0.6, glow: true}, name: "Néon", description: "Noir mat et points qui brillent.", free: false,
        face: "linear-gradient(145deg, #1e1b4b, #020617)", core: "#020617", pip: "#22d3ee",
        glow: "0 0 0.35em #22d3ee, 0 0 0.8em rgba(34, 211, 238, 0.7)", one: "#f0abfc", rim: "rgba(168, 85, 247, 0.9)",
    },
    {
        slug: "lave", look: {light: "#44403c", dark: "#0c0a09", pattern: "lava", pip: "#f97316", roughness: 0.85, glow: true}, name: "Lave", description: "Roche volcanique, points en fusion.", free: false,
        face: "radial-gradient(circle at 75% 85%, rgba(249, 115, 22, 0.4), transparent 45%), linear-gradient(145deg, #44403c, #0c0a09)",
        core: "#1c1917", pip: "radial-gradient(circle, #fef08a, #f97316 55%, #b91c1c)", glow: "0 0 0.5em rgba(249, 115, 22, 0.85)",
    },
    {
        slug: "galaxie", look: {light: "#312e81", dark: "#0f172a", pattern: "stars", pip: "#f5f3ff", roughness: 0.3, glow: true}, name: "Galaxie", description: "Un morceau de ciel étoilé.", free: false,
        face: "radial-gradient(circle at 18% 72%, #fff 0 1.2%, transparent 2.2%), radial-gradient(circle at 82% 18%, #fff 0 1%, transparent 2%), "
            + "radial-gradient(circle at 60% 88%, #fff 0 0.8%, transparent 1.8%), radial-gradient(circle at 30% 25%, rgba(167, 139, 250, 0.9), transparent 55%), "
            + "radial-gradient(circle at 80% 70%, rgba(236, 72, 153, 0.55), transparent 50%), linear-gradient(145deg, #312e81, #0f172a)",
        core: "#1e1b4b", pip: "#f5f3ff", glow: "0 0 0.4em rgba(196, 181, 253, 0.9)",
    },
    {
        slug: "bonbon", look: {light: "#fdf2f8", dark: "#f9a8d4", pip: "#db2777", roughness: 0.3}, name: "Bonbon", description: "Rose sucré, un point de chaque couleur.", free: false,
        face: "radial-gradient(circle at 28% 25%, rgba(255, 255, 255, 0.6), transparent 45%), linear-gradient(145deg, #fce7f3, #f9a8d4)",
        core: "#f472b6", pip: "#db2777", pips: ["#db2777", "#7c3aed", "#0ea5e9", "#16a34a", "#f59e0b", "#ef4444"],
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

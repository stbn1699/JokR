import {GAME_STYLES} from "../../backend/src/utils/gameStyles.ts";

/*
 * Styles du billard de la boutique (mêmes identifiants et prix que backend/src/utils/gameStyles.ts) : tapis (table),
 * jeux de billes et queues. Ce ne sont que des couleurs, lues par le dessin du billard (Components/Multi/billardDraw.ts
 * et billardBalls.ts). Les classiques sont offerts. On voit son propre tapis et ses billes ; la queue est celle du
 * joueur qui tire.
 */

type Style = { id: string; slug: string; name: string; description: string; free: boolean };

// trois teintes d'un dégradé en travers (bord clair, milieu, bord sombre)
export type Shades = [string, string, string];

export type PoolTable = Style & {
    // cadre (haut, milieu, bas), son liseré, bandes, tapis (centre, bord), repères, cuir des poches, lignes tracées
    wood: Shades;
    woodLine: string;
    cushion: string;
    felt: [string, string];
    diamond: string;
    pocket: string;
    mark: string;
    // métal des plaques autour des poches (clair, moyen, sombre) ; absent : chrome
    plate?: Shades;
};

export type PoolBalls = Style & {
    // rouges (1 à 7), jaunes (9 à 15), la noire (8), blanc (blanche, pastille du 8), le 8, points de la blanche ; reflet
    // (force, finesse), et reflet de métal
    red: string;
    yellow: string;
    black: string;
    white: string;
    number: string;
    dot: string;
    gloss: number;
    shine: number;
    metal?: boolean;
};

export type PoolCue = Style & {
    // de la pointe au talon : procédé, virole, flèche, bague, talon, incrustations (et leur place), embout
    tip: Shades;
    ferrule: Shades;
    shaft: Shades;
    joint: Shades;
    butt: Shades;
    inlay: Shades;
    inlays: number[];
    cap: Shades;
    // halo des incrustations
    glow?: string;
};

const withIds = <T extends Omit<Style, "id">>(prefix: string, list: T[]) => list.map(s => ({...s, id: `${prefix}-${s.slug}`}));

export const POOL_TABLES: PoolTable[] = withIds<Omit<PoolTable, "id">>("billard-tapis", [
    {
        slug: "classique", name: "Classique", description: "Le tapis vert et le cadre en bois.", free: true,
        wood: ["#b86a30", "#954f22", "#663414"], woodLine: "rgba(255, 220, 170, 0.3)", cushion: "#1a8a42", felt: ["#2fba62", "#22a052"],
        diamond: "#f3e7c9", pocket: "#2a1a0e", mark: "rgba(255, 255, 255, 0.3)",
    },
    {
        slug: "tournoi", name: "Tournoi", description: "Le bleu des grandes compétitions, cadre noir.", free: false,
        wood: ["#3b3b3b", "#1c1c1c", "#0a0a0a"], woodLine: "rgba(255, 255, 255, 0.18)", cushion: "#1f62b4", felt: ["#3a8ff0", "#2876d6"],
        diamond: "#e5e7eb", pocket: "#111111", mark: "rgba(255, 255, 255, 0.32)",
    },
    {
        slug: "bordeaux", name: "Bordeaux", description: "Tapis rouge vin et noyer, repères dorés.", free: false,
        wood: ["#6b4425", "#4a2c14", "#2e1a0a"], woodLine: "rgba(253, 230, 138, 0.25)", cushion: "#8a1a2e", felt: ["#c42d47", "#a32038"],
        diamond: "#fde68a", pocket: "#1f120a", mark: "rgba(255, 255, 255, 0.28)", plate: ["#f8e7b9", "#c79b4b", "#6b4c1f"],
    },
    {
        slug: "noir", name: "Anthracite", description: "Tapis gris sombre et cadre acier.", free: false,
        wood: ["#a3abb6", "#6b7280", "#374151"], woodLine: "rgba(255, 255, 255, 0.4)", cushion: "#1f2328", felt: ["#40464f", "#2a2e35"],
        diamond: "#f87171", pocket: "#0b0b0b", mark: "rgba(255, 255, 255, 0.25)", plate: ["#dfe3e8", "#757d88", "#262a30"],
    },
    {
        slug: "violet", name: "Violet", description: "Tapis violet, cadre laqué noir.", free: false,
        wood: ["#2b2b33", "#18181d", "#08080a"], woodLine: "rgba(196, 181, 253, 0.3)", cushion: "#6a37b0", felt: ["#9c5fe6", "#8047cc"],
        diamond: "#c4b5fd", pocket: "#0d0a14", mark: "rgba(255, 255, 255, 0.3)", plate: ["#e9e4f5", "#9b93ad", "#3d3650"],
    },
    {
        slug: "erable", name: "Érable", description: "Érable clair et tapis bleu canard.", free: false,
        wood: ["#e2c08d", "#c9a06a", "#a57c47"], woodLine: "rgba(255, 255, 255, 0.35)", cushion: "#138482", felt: ["#26bdb9", "#1aa19d"],
        diamond: "#5b3a1a", pocket: "#3a2614", mark: "rgba(255, 255, 255, 0.32)",
    },
    {
        slug: "or", name: "Prestige", description: "Cadre doré et tapis émeraude.", free: false,
        wood: ["#fde68a", "#d4a017", "#8a6408"], woodLine: "rgba(255, 255, 240, 0.55)", cushion: "#11663c", felt: ["#22985c", "#187a48"],
        diamond: "#ffffff", pocket: "#1a1206", mark: "rgba(255, 255, 255, 0.3)", plate: ["#fff4c2", "#d9a91c", "#7a5806"],
    },
    {
        slug: "glace", name: "Glace", description: "Tapis bleu glacier et cadre blanc.", free: false,
        wood: ["#ffffff", "#e2e8f0", "#b8c4d2"], woodLine: "rgba(255, 255, 255, 0.7)", cushion: "#4fa8cc", felt: ["#9ad8f0", "#6bbfe0"],
        diamond: "#0ea5e9", pocket: "#1e293b", mark: "rgba(255, 255, 255, 0.6)",
    },
]);

export const POOL_BALLS: PoolBalls[] = withIds<Omit<PoolBalls, "id">>("billard-billes", [
    {
        slug: "classique", name: "Classiques", description: "Les couleurs de toujours.", free: true,
        red: "#e8262d", yellow: "#ffd01c", black: "#111827",
        white: "#f6f6f0", number: "#111827", dot: "#c81e28", gloss: 0.75, shine: 50,
    },
    {
        slug: "pastel", name: "Pastel", description: "Des couleurs douces comme des dragées.", free: false,
        red: "#f4a3a3", yellow: "#fde68a", black: "#475569",
        white: "#fffdf7", number: "#334155", dot: "#f472b6", gloss: 0.5, shine: 30,
    },
    {
        slug: "neon", name: "Néon", description: "Couleurs fluo qui claquent sur le tapis.", free: false,
        red: "#ff2d55", yellow: "#f5ff00", black: "#0a0a0a",
        white: "#ffffff", number: "#0a0a0a", dot: "#00e5ff", gloss: 0.9, shine: 70,
    },
    {
        slug: "retro", name: "Rétro", description: "Ivoire et couleurs passées d'un vieux café.", free: false,
        red: "#a23b2a", yellow: "#d9b44a", black: "#1f1f1f",
        white: "#efe6cf", number: "#2b2118", dot: "#8b2e1f", gloss: 0.35, shine: 20,
    },
    {
        slug: "bijoux", name: "Pierres précieuses", description: "Rubis, topaze et onyx.", free: false,
        red: "#9b111e", yellow: "#f5b700", black: "#0b0b12",
        white: "#f8f8ff", number: "#0b0b12", dot: "#9b111e", gloss: 1, shine: 90,
    },
    {
        slug: "bonbon", name: "Bonbons", description: "Acidulées, sucrées, à croquer.", free: false,
        red: "#ff8787", yellow: "#ffe066", black: "#4c2a6b",
        white: "#fff0f6", number: "#862e9c", dot: "#f06595", gloss: 0.6, shine: 40,
    },
    {
        slug: "chrome", name: "Chrome", description: "Billes de métal poli qui reflètent la salle.", free: false,
        red: "#e8262d", yellow: "#ffd01c", black: "#1f2937",
        white: "#e9edf2", number: "#111827", dot: "#c81e28", gloss: 1.1, shine: 25, metal: true,
    },
]);

const CLASSIC_CUE: Omit<PoolCue, keyof Style> = {
    tip: ["#3b82f6", "#1d4ed8", "#1e3a8a"], ferrule: ["#f5f5f4", "#fafaf9", "#a8a29e"], shaft: ["#c8a165", "#f2d9a6", "#9c7440"],
    joint: ["#1c1917", "#57534e", "#0c0a09"], butt: ["#4a1d0c", "#8b3a17", "#2c0f05"], inlay: ["#a16207", "#fde68a", "#713f12"],
    inlays: [84, 96, 108], cap: ["#0c0a09", "#44403c", "#0c0a09"],
};

export const POOL_CUES: PoolCue[] = withIds<Omit<PoolCue, "id">>("billard-queue", [
    {slug: "classique", name: "Classique", description: "Érable et talon acajou.", free: true, ...CLASSIC_CUE},
    {
        slug: "ebene", name: "Ébène", description: "Toute noire, incrustée d'or.", free: false, ...CLASSIC_CUE,
        shaft: ["#2a2522", "#4a423d", "#151210"], joint: ["#a16207", "#fde68a", "#713f12"], butt: ["#0c0a09", "#3a3330", "#000000"],
        inlay: ["#b45309", "#fde68a", "#78350f"], inlays: [80, 88, 96, 104, 112],
    },
    {
        slug: "carbone", name: "Carbone", description: "Fibre de carbone et filets rouges.", free: false, ...CLASSIC_CUE,
        shaft: ["#2d3138", "#5a616b", "#1a1d22"], joint: ["#9ca3af", "#e5e7eb", "#4b5563"], butt: ["#111317", "#3a3f47", "#050607"],
        inlay: ["#dc2626", "#f87171", "#7f1d1d"], inlays: [90, 104], cap: ["#4b5563", "#9ca3af", "#1f2937"],
    },
    {
        slug: "erable", name: "Érable blond", description: "Tout en érable clair, filets bleus.", free: false, ...CLASSIC_CUE,
        shaft: ["#e8cf9e", "#fff1d0", "#c9a96e"], joint: ["#f5f5f4", "#ffffff", "#a8a29e"], butt: ["#d9b27a", "#f3d9a8", "#a8814c"],
        inlay: ["#1e3a8a", "#60a5fa", "#172554"], cap: ["#e7e5e4", "#ffffff", "#a8a29e"],
    },
    {
        slug: "rouge", name: "Rouge course", description: "Talon rouge vif, bagues blanches.", free: false, ...CLASSIC_CUE,
        joint: ["#e5e7eb", "#ffffff", "#9ca3af"], butt: ["#7f1d1d", "#ef4444", "#450a0a"], inlay: ["#e5e7eb", "#ffffff", "#9ca3af"],
        inlays: [82, 92, 102, 112],
    },
    {
        slug: "neon", name: "Néon", description: "Noire, avec des bagues qui brillent.", free: false, ...CLASSIC_CUE,
        tip: ["#22d3ee", "#67e8f9", "#0e7490"], shaft: ["#111827", "#374151", "#030712"], joint: ["#a21caf", "#f0abfc", "#701a75"],
        butt: ["#0b1020", "#1e1b4b", "#020617"], inlay: ["#0891b2", "#67e8f9", "#155e75"], inlays: [84, 92, 100, 108], glow: "#22d3ee",
    },
    {
        slug: "or", name: "Or", description: "Une queue en or massif (ou presque).", free: false, ...CLASSIC_CUE,
        shaft: ["#d4a017", "#fde68a", "#8a6408"], butt: ["#b45309", "#fbbf24", "#78350f"], inlay: ["#fff7ed", "#ffffff", "#fcd34d"],
        cap: ["#78350f", "#fbbf24", "#451a03"],
    },
    {
        slug: "dragon", name: "Dragon", description: "Écailles vertes et griffes rouges.", free: false, ...CLASSIC_CUE,
        joint: ["#a16207", "#fef08a", "#713f12"], butt: ["#064e3b", "#10b981", "#022c22"], inlay: ["#b91c1c", "#f87171", "#7f1d1d"],
        inlays: [80, 86, 92, 98, 104, 110],
    },
]);

export const POOL_TABLE_PRICE = GAME_STYLES["pool-table"].price;
export const POOL_BALLS_PRICE = GAME_STYLES["pool-balls"].price;
export const POOL_CUE_PRICE = GAME_STYLES["pool-cue"].price;

// Style d'un identifiant (inconnu ou null : le classique, le premier)
const pick = <T extends Style>(list: T[]) => (id: string | null | undefined): T => list.find(s => s.id === id) ?? list[0]!;
export const poolTable = pick(POOL_TABLES);
export const poolBalls = pick(POOL_BALLS);
export const poolCue = pick(POOL_CUES);

// Nom d'un style du billard (statistiques de la boutique), undefined s'il n'en est pas un
export function findPoolStyle(id: string | null | undefined): string | undefined {
    const table = POOL_TABLES.find(s => s.id === id);
    if (table) return `Tapis de billard ${table.name.toLowerCase()}`;
    const balls = POOL_BALLS.find(s => s.id === id);
    if (balls) return `Billes ${balls.name.toLowerCase()}`;
    const cue = POOL_CUES.find(s => s.id === id);
    if (cue) return `Queue ${cue.name.toLowerCase()}`;
    return undefined;
}

import type {CSSProperties} from "react";
import {GAME_STYLES} from "../../backend/src/utils/gameStyles.ts";

/*
 * Tapis du Yams de la boutique (mêmes identifiants et prix que backend/src/utils/gameStyles.ts) : le feutre, le cadre,
 * ses repères, le marquage et la barre des dés gardés (voir Components/Dice/DiceTable3D.scss). Le classique est offert.
 * Chacun voit son propre tapis.
 */

export const YAMS_FELT_PRICE = GAME_STYLES["yams-felt"].price;
export const DEFAULT_YAMS_FELT_ID = "yams-tapis-classique";

export type YamsFelt = {
    id: string;
    slug: string;
    name: string;
    description: string;
    free: boolean;
    // feutre (fond CSS, sous un grain fin), cadre (fond CSS), repères du cadre, marquage « Yams », barre des dés gardés
    felt: string;
    rail: string;
    sight: string;
    ink: string;
    bar: string;
    // coutures autour du tapis (cuir)
    stitch?: string;
};

const FELTS: Omit<YamsFelt, "id">[] = [
    {
        slug: "classique", name: "Classique", description: "Le feutre vert et le cadre en bois.", free: true,
        felt: "radial-gradient(ellipse at 50% 42%, #2f9a59, #1f7c45 45%, #165f34 80%, #104a28)",
        rail: "linear-gradient(160deg, #8a5a2e, #5b3415 45%, #3d220c)", sight: "#f3e7c9", ink: "rgba(255, 255, 255, 0.08)", bar: "#6b3f1b",
    },
    {
        slug: "casino", name: "Casino", description: "Feutre rouge et laque noire, repères dorés.", free: false,
        felt: "radial-gradient(ellipse at 50% 42%, #c0263a, #9b1b2c 45%, #761423 80%, #5a0e1a)",
        rail: "linear-gradient(160deg, #3a3a3a, #141414 45%, #050505)", sight: "#facc15", ink: "rgba(250, 204, 21, 0.16)", bar: "#1a1a1a",
    },
    {
        slug: "royal", name: "Bleu royal", description: "Feutre bleu profond et noyer sombre.", free: false,
        felt: "radial-gradient(ellipse at 50% 42%, #2f6fd0, #1f52a8 45%, #173f84 80%, #102e63)",
        rail: "linear-gradient(160deg, #6b4425, #432611 45%, #2a1608)", sight: "#fde68a", ink: "rgba(253, 230, 138, 0.13)", bar: "#3a210d",
    },
    {
        slug: "velours", name: "Velours", description: "Velours violet qui accroche la lumière.", free: false,
        felt: "radial-gradient(ellipse at 32% 28%, rgba(255, 255, 255, 0.14), transparent 42%), "
            + "radial-gradient(ellipse at 50% 42%, #7e3fbf, #5d2a95 45%, #461f72 80%, #321554)",
        rail: "linear-gradient(160deg, #2b2b33, #121216 45%, #050507)", sight: "#e5e7eb", ink: "rgba(255, 255, 255, 0.1)", bar: "#18181d",
    },
    {
        slug: "cuir", name: "Cuir", description: "Cuir brun cousu main, cadre cognac.", free: false,
        felt: "radial-gradient(ellipse at 50% 40%, #6b4a33, #4e3322 50%, #2f1e13)",
        rail: "linear-gradient(160deg, #b5651d, #7a3e10 45%, #4f270a)", sight: "#f5deb3", ink: "rgba(245, 222, 179, 0.12)", bar: "#2a1a10",
        stitch: "rgba(245, 222, 179, 0.5)",
    },
    {
        slug: "ardoise", name: "Ardoise", description: "Feutre gris ardoise et chêne clair.", free: false,
        felt: "radial-gradient(ellipse at 50% 42%, #5b6470, #47505b 45%, #363d46 80%, #282d34)",
        rail: "linear-gradient(160deg, #d8b27a, #b38650 45%, #8a6235)", sight: "#3f2a14", ink: "rgba(255, 255, 255, 0.09)", bar: "#a37a45",
    },
    {
        slug: "sable", name: "Sable", description: "Un tapis couleur de plage, cadre blanchi.", free: false,
        felt: "radial-gradient(ellipse at 50% 42%, #e6d3a8, #d6be8a 45%, #c4a870 80%, #b0935a)",
        rail: "linear-gradient(160deg, #f5f0e6, #ddd3c0 45%, #bfb39b)", sight: "#8a6a3a", ink: "rgba(90, 60, 20, 0.13)", bar: "#c9bda5",
    },
    {
        slug: "menthe", name: "Menthe", description: "Vert menthe tout doux, cadre blanc.", free: false,
        felt: "radial-gradient(ellipse at 50% 42%, #8fe3c4, #6dd0ad 45%, #4fb893 80%, #3a9d7b)",
        rail: "linear-gradient(160deg, #ffffff, #e5e7eb 45%, #c7cbd1)", sight: "#0f766e", ink: "rgba(15, 118, 110, 0.15)", bar: "#d1d5db",
    },
    {
        slug: "nuit", name: "Nuit étoilée", description: "Bleu nuit semé d'étoiles, cadre chromé.", free: false,
        felt: "radial-gradient(circle at 20% 30%, #fff 0 1px, transparent 2px) 0 0 / 90px 70px, "
            + "radial-gradient(circle at 70% 60%, rgba(255, 255, 255, 0.7) 0 1px, transparent 2px) 0 0 / 130px 110px, "
            + "radial-gradient(ellipse at 50% 42%, #1e2a5a, #152046 45%, #0e1633 80%, #0a1026)",
        rail: "linear-gradient(160deg, #e5e7eb, #9ca3af 45%, #4b5563)", sight: "#93c5fd", ink: "rgba(147, 197, 253, 0.13)", bar: "#6b7280",
    },
];

export const YAMS_FELTS: YamsFelt[] = FELTS.map(f => ({...f, id: `yams-tapis-${f.slug}`}));

export const DEFAULT_YAMS_FELT: YamsFelt = YAMS_FELTS[0]!;

// Tapis d'un identifiant (inconnu ou null : le classique)
export const yamsFelt = (id: string | null | undefined): YamsFelt => YAMS_FELTS.find(f => f.id === id) ?? DEFAULT_YAMS_FELT;

export const findYamsFelt = (id: string | null | undefined) => YAMS_FELTS.find(f => f.id === id);

// Variables CSS du tapis (lues par DiceTable3D.scss)
export const feltVars = (felt: YamsFelt) => ({
    "--felt": felt.felt, "--rail-bg": felt.rail, "--sight": felt.sight, "--ink": felt.ink, "--bar": felt.bar,
    "--stitch": felt.stitch ?? "transparent",
} as CSSProperties);

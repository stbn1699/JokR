import type {CSSProperties} from "react";

/*
 * Tapis du Yams : le feutre, le cadre, ses repères, le marquage et la barre des dés gardés
 * (voir Components/Dice/DiceTable3D.scss).
 */

export type YamsFelt = { felt: string; rail: string; sight: string; ink: string; bar: string };

export const YAMS_FELT: YamsFelt = {
    felt: "radial-gradient(ellipse at 50% 42%, #2f9a59, #1f7c45 45%, #165f34 80%, #104a28)",
    rail: "linear-gradient(160deg, #8a5a2e, #5b3415 45%, #3d220c)", sight: "#f3e7c9", ink: "rgba(255, 255, 255, 0.08)", bar: "#6b3f1b",
};

// Variables CSS du tapis (lues par DiceTable3D.scss)
export const feltVars = (felt: YamsFelt) => ({
    "--felt": felt.felt, "--rail-bg": felt.rail, "--sight": felt.sight, "--ink": felt.ink, "--bar": felt.bar, "--stitch": "transparent",
} as CSSProperties);

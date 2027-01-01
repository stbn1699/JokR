import type {XpStep} from "../../Services/leveling.ts";

// Attente avant le premier remplissage des jauges d'XP et le défilement des gains (ms)
export const START_DELAY_MS = 450;

// Étape de la barre, avec la limite entre le gain de base et le bonus du multiplicateur
export type GaugeStep = XpStep & { baseEnd: number };

// Répartit le gain de base (avant multiplication) sur les étapes ; le reste de chaque étape est le bonus
export function withBase(steps: XpStep[], base: number): GaugeStep[] {
    let left = base;
    return steps.map(s => {
        const part = Math.min(s.to - s.from, Math.max(0, left));
        left -= part;
        return {...s, baseEnd: s.from + part};
    });
}

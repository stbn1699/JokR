/*
 * Flammes du feu du morpion, dans un carré de 100 : des langues de feu plantées le long des traits (pencil.ts), qui
 * montent toujours vers le haut. `at` : endroit du trait, de 0 à 1 ; chacune s'allume quand le trait y passe.
 */

export type Flame = { x: number; y: number; at: number; stroke: number; outer: string; inner: string };

// une langue de feu, pied en (0, 0) : largeur, hauteur, penchée de `lean`
const tongue = (w: number, h: number, lean: number) => {
    const p = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    return `M${p(-w, 0)}C${p(-w * 1.15, -h * 0.35)} ${p(-w * 0.1, -h * 0.45)} ${p(lean, -h)}`
        + `C${p(w * 0.35 + lean * 0.4, -h * 0.62)} ${p(w * 1.2, -h * 0.4)} ${p(w, 0)}C${p(w, w * 0.9)} ${p(-w, w * 0.9)} ${p(-w, 0)}Z`;
};

const flame = (x: number, y: number, at: number, stroke: number, size: number, i: number): Flame => {
    const w = 6.5 * size, h = (i % 2 ? 23 : 17) * size, lean = [2.5, -3, 1, -1.5, 3][i % 5]! * size;
    return {x, y, at, stroke, outer: tongue(w, h, lean), inner: tongue(w * 0.5, h * 0.55, lean * 0.6)};
};

const ALONG = [0.04, 0.23, 0.41, 0.6, 0.79, 0.96];
const RING = 11;

export const FLAMES: Record<0 | 1, Flame[]> = {
    0: [
        ...ALONG.map((t, i) => flame(21 + 58 * t, 23 + 55 * t, t, 0, i === 2 ? 1.15 : 1, i)),
        ...ALONG.map((t, i) => flame(78 - 56 * t, 21 + 58 * t, t, 1, 1, i + 1)),
    ],
    // le bas de l'anneau brûle vers le trou : flammes plus courtes ; le tracé part du haut et tourne vers la gauche
    1: Array.from({length: RING}, (_, i) => {
        const angle = -Math.PI / 2 - (i / RING) * 2 * Math.PI, below = Math.sin(angle) > 0.3;
        return flame(50.5 + 30 * Math.cos(angle), 50 + 30 * Math.sin(angle), i / RING, 0, below ? 0.72 : 1, i);
    }),
};

// braises qui s'envolent : départ, dérive, taille
export const EMBERS: [number, number, number, number][] = [[34, 34, -7, 1.7], [66, 30, 6, 1.3], [50, 46, 4, 1.5]];

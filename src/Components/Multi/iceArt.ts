/*
 * Formes de la glace du morpion, dans un carré de 100 : un barreau de la croix (vertical, centré en 0) et les facettes
 * de l'anneau du rond. Chaque facette a sa lumière, de -1 (ombre) à 1 (reflet).
 */

export type Facet = { d: string; light: number };

const poly = (points: number[][]) => `M${points.map(([x, y]) => `${x!.toFixed(1)} ${y!.toFixed(1)}`).join("L")}Z`;

// barreau taillé : contour ébréché, face éclairée à gauche, face à l'ombre à droite
export const BAR = {
    outline: poly([[-8, -40], [0, -45], [8.5, -39], [9.5, -13], [8, 9], [9.5, 37], [1, 45], [-8.5, 40], [-7.5, 14], [-9.5, -11]]),
    facets: [
        {d: poly([[-8, -40], [0, -45], [-2.5, -35], [-3.5, -12], [-9.5, -11]]), light: 0.9},
        {d: poly([[-9.5, -11], [-3.5, -12], [-2.5, 15], [-7.5, 14]]), light: 0.45},
        {d: poly([[-7.5, 14], [-2.5, 15], [-3, 36], [1, 45], [-8.5, 40]]), light: 0.7},
        {d: poly([[0, -45], [8.5, -39], [9.5, -13], [4, -14], [3.5, -35], [-2.5, -35]]), light: -0.25},
        {d: poly([[9.5, -13], [8, 9], [3.5, 11], [4, -14]]), light: -0.75},
        {d: poly([[8, 9], [9.5, 37], [1, 45], [-3, 36], [4, 34], [3.5, 11]]), light: -0.5},
    ] as Facet[],
    cracks: "M-6 -24L1 -20L-1 -13L5 -8M-5 24L0 20L5 25M0 20L1 13",
};

// anneau : une facette extérieure et une intérieure par côté, éclairées depuis le haut à gauche
const SIDES = 11;
const OUTER = [37, 35.5, 37.5, 36, 38, 35.5, 37, 36, 37.5, 35.5, 36.5], INNER = [19, 20.5, 19.5, 20, 18.5, 20.5, 19, 20, 19.5, 20.5, 19];
const angle = (i: number) => (i / SIDES) * 2 * Math.PI - 1.4;
const at = (i: number, r: number) => [50 + r * Math.cos(angle(i)), 50 + r * Math.sin(angle(i))];
const corners = Array.from({length: SIDES}, (_, i) => ({outer: at(i, OUTER[i]!), mid: at(i, 28.5), inner: at(i, INNER[i]!)}));

export const RING = {
    // les deux contours ensemble (evenodd : le trou)
    outline: poly(corners.map(c => c.outer)) + poly(corners.map(c => c.inner)),
    facets: corners.flatMap((c, i): Facet[] => {
        const next = corners[(i + 1) % SIDES]!;
        const toLight = Math.cos(angle(i + 0.5) + 2.2);
        return [
            {d: poly([c.outer, next.outer, next.mid, c.mid]), light: toLight * 0.9 + (i % 2 ? 0.12 : -0.05)},
            {d: poly([c.mid, next.mid, next.inner, c.inner]), light: -toLight * 0.7 + (i % 2 ? -0.1 : 0.08)},
        ];
    }),
    cracks: "M27 34L32 38L30 43M69 70L66 64L71 60M54 79L52 73",
};

// éclat à quatre branches
export const GLINT = "M0 -7L1.3 -1.3L7 0L1.3 1.3L0 7L-1.3 1.3L-7 0L-1.3 -1.3Z";

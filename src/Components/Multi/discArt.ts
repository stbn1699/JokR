/*
 * Formes des jetons du quatre en ligne, centrées en 0, rayon 45 : les facettes de la glace et des pierres, les plaques
 * de croûte de la braise, les bosses du biscuit. `light` : de -1 (ombre) à 1 (reflet).
 */

export type Facet = { d: string; light: number };

const point = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
const turn = (i: number, n: number) => (i / n) * 2 * Math.PI - Math.PI / 2;
// lumière d'une face tournée vers l'angle `a`, éclairée d'en haut à gauche
const toLight = (a: number) => Math.cos(a + 2.2);

export const STAR = Array.from({length: 10}, (_, i) => point(i % 2 ? 9.5 : 21, turn(i, 10)).replace(" ", ",")).join(" ");

// Pierre taillée : la table au milieu, les étoiles autour, puis la ceinture de facettes
const GEM = 8;
export const GEM_FACETS: Facet[] = Array.from({length: GEM}, (_, i) => {
    const a = turn(i, GEM), b = turn(i + 1, GEM), mid = turn(i + 0.5, GEM);
    return [
        {d: `M${point(25, a)}L${point(25, b)}L${point(35, mid)}Z`, light: toLight(mid) * 0.9},
        {d: `M${point(25, a)}L${point(35, mid)}L${point(46, mid)}L${point(46, a)}Z`, light: toLight(a + 0.2) * 0.6 + 0.12},
        {d: `M${point(25, b)}L${point(35, mid)}L${point(46, mid)}L${point(46, b)}Z`, light: toLight(b - 0.2) * 0.6 - 0.12},
    ];
}).flat();
export const GEM_TABLE = `M${Array.from({length: GEM}, (_, i) => point(25, turn(i, GEM))).join("L")}Z`;

// Palet de glace : des éclats irréguliers sur le pourtour
const CHIPS = 11, DEPTH = [29, 32, 27, 31, 28, 33, 28, 30, 27, 32, 29];
export const ICE_FACETS: Facet[] = Array.from({length: CHIPS}, (_, i) => {
    const a = turn(i, CHIPS), b = turn(i + 1, CHIPS), next = DEPTH[(i + 1) % CHIPS]!;
    return {d: `M${point(46, a)}L${point(46, b)}L${point(next, b)}L${point(DEPTH[i]!, a)}Z`, light: toLight((a + b) / 2) * 0.8 + (i % 2 ? 0.15 : -0.1)};
});
export const ICE_CRACKS = "M-31 -8L-23 -4L-25 5M27 14L20 17L22 25M6 -34L4 -26L10 -22";

// Braise : des plaques de croûte sombre, la lave brille entre elles
const CRUST = 9, GAP = 0.09;
export const FIRE_CRUST = Array.from({length: CRUST}, (_, i) => {
    const a = turn(i, CRUST) + GAP, b = turn(i + 1, CRUST) - GAP, r = [29, 32, 27][i % 3]!;
    return `M${point(46, a)}L${point(46, (a + b) / 2)}L${point(46, b)}L${point(r + 2, b)}L${point(r - 2, (a + b) / 2)}L${point(r + 1, a)}Z`;
}).join("");

// Biscuit : le bord cranté, les trous de fourchette, les grains de sucre
export const BISCUIT_EDGE = `M${Array.from({length: 48}, (_, i) => point(i % 2 ? 42.5 : 45.5, turn(i, 48))).join("L")}Z`;
export const BISCUIT_HOLES = Array.from({length: 8}, (_, i) => [30 * Math.cos(turn(i + 0.5, 8)), 30 * Math.sin(turn(i + 0.5, 8))] as const);
export const SUGAR = [[-14, -29], [22, -20], [-28, 7], [27, 13], [-9, 27], [12, 31], [3, -25], [-23, -15]] as const;

// Éclat à quatre branches (clip-path, en %)
export const GLINT = "polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%)";

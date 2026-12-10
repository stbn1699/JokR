/*
 * Chemin des niveaux d'hiver (SeasonLevelsMap) : les niveaux d'un monde, tous visibles à l'écran, sur un chemin qui
 * serpente (une rangée de gauche à droite, la suivante de droite à gauche…), recalculé pour la place disponible.
 *
 * On essaie chaque nombre de niveaux par rangée et on garde celui qui laisse le plus de place à chaque niveau dans la
 * zone (largeur × hauteur) ; à place égale, celui qui a le moins de rangées. Une rangée est plus haute qu'un niveau
 * n'est large (ROW_RATIO) : sous chaque niveau, son nom et son meilleur temps ont leur place. Si même la meilleure
 * répartition serre trop les niveaux (petit écran), on ne tient plus compte de la hauteur : autant de niveaux par
 * rangée que la largeur le permet, et la page défile.
 *
 * Placement « au hasard » mais toujours le même pour un monde (tirage à graine) : dans sa rangée, chaque niveau
 * monte ou descend à tour de rôle (le chemin zigzague) d'une hauteur tirée au sort, et glisse un peu à gauche ou à
 * droite. Les écarts restent dans la bande de la rangée et l'ordre des niveaux dans la rangée ne change pas : le
 * chemin ne se croise jamais, et deux niveaux ne se touchent pas.
 */

export type PathPoint = { x: number; y: number };

export type PathLayout = {
    points: PathPoint[];
    // place d'un niveau (distance entre deux niveaux voisins d'une rangée)
    cell: number;
    // hauteur d'une rangée
    rowHeight: number;
    columns: number;
    rows: number;
    width: number;
    height: number;
};

// En dessous de cette place par niveau (px), les niveaux deviennent trop petits : on laisse défiler
export const MIN_CELL = 92;
// Au-delà, ils seraient trop espacés : on resserre et on centre
export const MAX_CELL = 150;
// Hauteur d'une rangée par rapport à la place d'un niveau (le nom et le temps sous chaque niveau)
export const ROW_RATIO = 1.5;
// Écarts tirés au sort, en part de la place d'un niveau : montée ou descente (de MIN à MAX), glissement de côté
const RISE_MIN = 0.08;
const RISE_MAX = 0.24;
const SHIFT = 0.14;

// Tirage à graine (mulberry32) : nombres entre 0 et 1, toujours les mêmes pour une graine
function seeded(seed: number): () => number {
    let a = (Math.imul(seed | 0, 0x9e3779b1) ^ 0x2545f491) >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function winterPath(count: number, width: number, height: number, seed = 1): PathLayout {
    const n = Math.max(1, count);
    const w = Math.max(1, width);
    const h = Math.max(1, height);

    // meilleure répartition qui tient dans la zone
    let best = {columns: 1, cell: 0};
    for (let columns = 1; columns <= n; columns++) {
        const rows = Math.ceil(n / columns);
        const cell = Math.min(w / columns, h / (rows * ROW_RATIO));
        // à place égale (plafonnée), moins de rangées : le chemin reste bas
        if (Math.min(MAX_CELL, cell) >= Math.min(MAX_CELL, best.cell)) best = {columns, cell};
    }
    if (best.cell < MIN_CELL) {
        // trop serré : on garde la largeur, la page défilera
        const columns = Math.max(1, Math.min(n, Math.floor(w / MIN_CELL)));
        best = {columns, cell: Math.min(MAX_CELL, w / columns)};
    }
    const columns = best.columns;
    const rows = Math.ceil(n / columns);
    const cell = Math.min(MAX_CELL, best.cell);
    const rowHeight = cell * ROW_RATIO;
    // centré dans la largeur ; la hauteur est celle du chemin
    const left = (w - columns * cell) / 2;

    const random = seeded(seed);
    // sens de départ du zigzag tiré au sort
    const flip = random() < 0.5 ? 1 : -1;
    const points = Array.from({length: n}, (_, i) => {
        const row = Math.floor(i / columns);
        const inRow = i % columns;
        // une rangée sur deux se parcourt de droite à gauche
        const column = row % 2 === 0 ? inRow : columns - 1 - inRow;
        // zigzag : un niveau monte, le suivant descend, d'une hauteur tirée au sort (pas sur une rangée d'un seul niveau)
        const rise = columns > 1 ? (i % 2 === 0 ? flip : -flip) * (RISE_MIN + random() * (RISE_MAX - RISE_MIN)) * cell : 0;
        const shift = columns > 1 ? (random() * 2 - 1) * SHIFT * cell : 0;
        return {x: left + (column + 0.5) * cell + shift, y: (row + 0.5) * rowHeight + rise};
    });
    return {points, cell, rowHeight, columns, rows, width: w, height: rows * rowHeight};
}

// Courbe douce qui passe par les points (Catmull-Rom → Bézier), comme le chemin des niveaux des puzzles
export function smoothPath(points: PathPoint[]): string {
    if (points.length === 0) return "";
    let d = `M${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i - 1] ?? points[i]!, p1 = points[i]!, p2 = points[i + 1]!, p3 = points[i + 2] ?? p2;
        const c1 = {x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6};
        const c2 = {x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6};
        d += ` C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
}

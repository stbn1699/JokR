/*
 * Chemin des niveaux d'hiver (SeasonLevelsMap) : les niveaux d'un monde, tous visibles à l'écran, sur un chemin qui
 * serpente (une rangée de gauche à droite, la suivante de droite à gauche…), recalculé pour la place disponible.
 *
 * On essaie chaque nombre de niveaux par rangée et on garde celui qui laisse le plus de place à chaque niveau dans la
 * zone (largeur × hauteur) ; à place égale, celui qui a le moins de rangées. Si même le meilleur serre trop les
 * niveaux (petit écran), on ne tient plus compte de la hauteur : autant de niveaux par rangée que la largeur le
 * permet, et la page défile.
 * Les niveaux ondulent un peu autour de leur rangée, pour un chemin moins raide.
 */

export type PathPoint = { x: number; y: number };

export type PathLayout = {
    points: PathPoint[];
    // place d'un niveau (distance entre deux niveaux voisins)
    cell: number;
    columns: number;
    rows: number;
    width: number;
    height: number;
};

// En dessous de cette place par niveau (px), les niveaux deviennent trop petits : on laisse défiler
export const MIN_CELL = 92;
// Au-delà, ils seraient trop espacés : on resserre et on centre
export const MAX_CELL = 150;

export function winterPath(count: number, width: number, height: number): PathLayout {
    const n = Math.max(1, count);
    const w = Math.max(1, width);
    const h = Math.max(1, height);

    // meilleure répartition qui tient dans la zone
    let best = {columns: 1, cell: 0};
    for (let columns = 1; columns <= n; columns++) {
        const rows = Math.ceil(n / columns);
        const cell = Math.min(w / columns, h / rows);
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
    const usedWidth = columns * cell;
    const usedHeight = rows * cell;
    // centré dans la largeur ; la hauteur est celle du chemin
    const left = (w - usedWidth) / 2;

    const points = Array.from({length: n}, (_, i) => {
        const row = Math.floor(i / columns);
        const inRow = i % columns;
        // une rangée sur deux se parcourt de droite à gauche
        const column = row % 2 === 0 ? inRow : columns - 1 - inRow;
        // petite ondulation autour de la rangée (pas sur une rangée d'un seul niveau)
        const wave = columns > 1 ? Math.sin((inRow / Math.max(1, columns - 1)) * Math.PI) * cell * 0.18 * (row % 2 === 0 ? 1 : -1) : 0;
        return {x: left + (column + 0.5) * cell, y: (row + 0.5) * cell + wave};
    });
    return {points, cell, columns, rows, width: w, height: Math.max(usedHeight, cell)};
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

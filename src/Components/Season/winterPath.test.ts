import {describe, expect, it} from "vitest";
import {MIN_CELL, smoothPath, winterPath} from "./winterPath.ts";

const inside = (layout: ReturnType<typeof winterPath>) =>
    layout.points.every(p => p.x >= 0 && p.x <= layout.width && p.y >= 0 && p.y <= layout.height);

// Tailles d'écran et graines (mondes) essayées
const SIZES = [[1400, 700], [1200, 560], [1024, 500], [800, 900], [375, 700]] as const;
const SEEDS = [1, 2, 3, 7, 10];

// Deux segments [a, b] et [c, d] se coupent (hors extrémités communes)
function cross(a: { x: number; y: number }, b: typeof a, c: typeof a, d: typeof a): boolean {
    const side = (p: typeof a, q: typeof a, r: typeof a) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

describe("winterPath", () => {
    it("grand écran : les 20 niveaux tiennent dans la zone, sur quelques rangées", () => {
        const layout = winterPath(20, 1200, 560);
        expect(layout.points).toHaveLength(20);
        expect(layout.height).toBeLessThanOrEqual(560);
        expect(layout.rows).toBeLessThanOrEqual(4);
        expect(inside(layout)).toBe(true);
    });

    it("serpente : la 2e rangée repart de la droite", () => {
        const {points, columns, cell} = winterPath(20, 1200, 560);
        expect(points[columns - 1]!.x).toBeGreaterThan(points[0]!.x);
        // le premier de la rangée suivante est sous le dernier de la rangée
        expect(Math.abs(points[columns]!.x - points[columns - 1]!.x)).toBeLessThan(cell * 0.5);
        expect(points[columns]!.y).toBeGreaterThan(points[columns - 1]!.y);
    });

    it("écran haut et étroit : plus de rangées, moins de colonnes", () => {
        const wide = winterPath(20, 1200, 560);
        const tall = winterPath(20, 600, 1000);
        expect(tall.columns).toBeLessThan(wide.columns);
        expect(tall.rows).toBeGreaterThan(wide.rows);
        expect(tall.height).toBeLessThanOrEqual(1000);
    });

    it("petit écran : jamais des niveaux trop serrés, la page défile", () => {
        const layout = winterPath(20, 360, 300);
        expect(layout.cell).toBeGreaterThanOrEqual(MIN_CELL);
        expect(layout.height).toBeGreaterThan(300);
        expect(inside(layout)).toBe(true);
    });

    it("le même monde a toujours le même chemin, un autre monde un autre", () => {
        expect(winterPath(20, 1200, 560, 3).points).toEqual(winterPath(20, 1200, 560, 3).points);
        expect(winterPath(20, 1200, 560, 4).points).not.toEqual(winterPath(20, 1200, 560, 3).points);
    });

    it("zigzague dans sa rangée : un niveau monte, le suivant descend", () => {
        const {points, columns, rowHeight} = winterPath(20, 1200, 560, 5);
        const offsets = points.slice(0, columns).map(p => p.y - rowHeight / 2);
        for (let i = 1; i < offsets.length; i++) expect(Math.sign(offsets[i]!)).toBe(-Math.sign(offsets[i - 1]!));
    });

    it("niveaux jamais l'un sur l'autre, et de la place sous chaque niveau pour son nom", () => {
        for (const [w, h] of SIZES) {
            for (const seed of SEEDS) {
                const {points, cell, columns} = winterPath(20, w, h, seed);
                for (let i = 0; i < points.length; i++) {
                    for (let j = i + 1; j < points.length; j++) {
                        const a = points[i]!, b = points[j]!;
                        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(cell * 0.7);
                        // rangées différentes : au moins une place d'écart en hauteur (nom et temps du niveau du dessus)
                        if (Math.floor(i / columns) !== Math.floor(j / columns)) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(cell);
                    }
                }
            }
        }
    });

    it("le chemin ne se croise jamais", () => {
        for (const [w, h] of SIZES) {
            for (const seed of SEEDS) {
                const {points} = winterPath(20, w, h, seed);
                for (let i = 0; i < points.length - 1; i++) {
                    for (let j = i + 2; j < points.length - 1; j++) {
                        expect(cross(points[i]!, points[i + 1]!, points[j]!, points[j + 1]!)).toBe(false);
                    }
                }
            }
        }
    });

    it("reste dans la zone", () => {
        for (const [w, h] of SIZES) for (const seed of SEEDS) expect(inside(winterPath(20, w, h, seed))).toBe(true);
    });
});

describe("smoothPath", () => {
    it("une courbe par segment", () => {
        const d = smoothPath([{x: 0, y: 0}, {x: 10, y: 0}, {x: 10, y: 10}]);
        expect(d.startsWith("M0.0 0.0")).toBe(true);
        expect(d.match(/C/g)).toHaveLength(2);
    });
});

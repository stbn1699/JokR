import {describe, expect, it} from "vitest";
import {MIN_CELL, smoothPath, winterPath} from "./winterPath.ts";

const inside = (layout: ReturnType<typeof winterPath>) =>
    layout.points.every(p => p.x >= 0 && p.x <= layout.width && p.y >= 0 && p.y <= layout.height);

describe("winterPath", () => {
    it("grand écran : les 20 niveaux tiennent dans la zone, sur quelques rangées", () => {
        const layout = winterPath(20, 1200, 560);
        expect(layout.points).toHaveLength(20);
        expect(layout.height).toBeLessThanOrEqual(560);
        expect(layout.rows).toBeLessThanOrEqual(4);
        expect(inside(layout)).toBe(true);
    });

    it("serpente : la 2e rangée repart de la droite", () => {
        const layout = winterPath(20, 1200, 560);
        const {points, columns} = layout;
        expect(points[columns - 1]!.x).toBeGreaterThan(points[0]!.x);
        // le premier de la rangée suivante est juste sous le dernier de la rangée
        expect(Math.abs(points[columns]!.x - points[columns - 1]!.x)).toBeLessThan(1);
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

    it("niveaux voisins jamais l'un sur l'autre", () => {
        for (const [w, h] of [[1400, 700], [1024, 500], [800, 900], [375, 700]] as const) {
            const {points, cell} = winterPath(20, w, h);
            for (let i = 1; i < points.length; i++) {
                const d = Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
                expect(d).toBeGreaterThan(cell * 0.7);
            }
        }
    });
});

describe("smoothPath", () => {
    it("une courbe par segment", () => {
        const d = smoothPath([{x: 0, y: 0}, {x: 10, y: 0}, {x: 10, y: 10}]);
        expect(d.startsWith("M0.0 0.0")).toBe(true);
        expect(d.match(/C/g)).toHaveLength(2);
    });
});

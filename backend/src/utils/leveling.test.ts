import {describe, expect, it} from "vitest";
import {accountXpToNext, addXp, gameXpToNext} from "./leveling.js";

// XP totale pour atteindre un niveau en partant du niveau 1
const totalTo = (level: number, cost: (level: number) => number) =>
    Array.from({length: level - 1}, (_, i) => cost(i + 1)).reduce((a, b) => a + b, 0);

describe("accountXpToNext", () => {
    it("suit la formule 100 + 17 × niveau²", () => {
        expect(accountXpToNext(1)).toBe(117);
        expect(accountXpToNext(10)).toBe(1800);
        expect(accountXpToNext(99)).toBe(166717);
    });

    it("tient le rythme visé : niveau 100 en ~2,5 ans à ~6 000 XP par jour, niveau 10 en ~10 jours à ~600 XP par jour", () => {
        expect(totalTo(100, accountXpToNext) / 6000).toBeGreaterThan(880);
        expect(totalTo(100, accountXpToNext) / 6000).toBeLessThan(950);
        expect(totalTo(10, accountXpToNext) / 600).toBeLessThan(12);
        expect(totalTo(20, accountXpToNext) / 600).toBeLessThan(80);
    });
});

describe("gameXpToNext", () => {
    it("suit la formule ceil(2050 × (1 − e^(−level / 20)))", () => {
        expect(gameXpToNext(1)).toBe(100);
        expect(gameXpToNext(2)).toBe(196);
        expect(gameXpToNext(10)).toBe(807);
        expect(gameXpToNext(100)).toBe(2037);
    });

    it("demande toujours plus d'XP, sans dépasser le palier", () => {
        for (let level = 1; level < 300; level++) {
            expect(gameXpToNext(level + 1)).toBeGreaterThanOrEqual(gameXpToNext(level));
            expect(gameXpToNext(level)).toBeLessThanOrEqual(2050);
        }
    });
});

describe("addXp", () => {
    it("suit la courbe du compte par défaut", () => {
        expect(addXp(1, 0, 116)).toEqual({level: 1, xp: 116});
        expect(addXp(1, 0, 117)).toEqual({level: 2, xp: 0});
    });

    it("enchaîne plusieurs niveaux d'un coup", () => {
        // 117 (1→2) + 168 (2→3) + 253 (3→4) = 538, il reste 62
        expect(addXp(1, 0, 600)).toEqual({level: 4, xp: 62});
    });

    it("suit la courbe d'un jeu si on la donne", () => {
        // 100 (1→2) + 196 (2→3) + 286 (3→4) = 582, il reste 18
        expect(addXp(1, 0, 600, gameXpToNext)).toEqual({level: 4, xp: 18});
        expect(addXp(1, 90, 30, gameXpToNext)).toEqual({level: 2, xp: 20});
    });

    it("ignore un gain négatif", () => {
        expect(addXp(3, 50, -100)).toEqual({level: 3, xp: 50});
    });
});

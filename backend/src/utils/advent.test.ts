import {describe, expect, it} from "vitest";
import {ADVENT_DAY_COUNT, ADVENT_DAYS, ADVENT_ITEMS, adventActive, adventEnded, adventPromoted, adventReward, adventUnlocked} from "./advent.js";
import {shopItem, shopCategoryItems} from "./shop.js";

describe("calendrier de l'avent", () => {
    it("a 24 cases, chacune avec quelque chose dedans", () => {
        expect(ADVENT_DAYS).toHaveLength(ADVENT_DAY_COUNT);
        for (const reward of ADVENT_DAYS) {
            expect((reward.credits ?? 0) + (reward.xp ?? 0) > 0 || reward.item !== undefined).toBe(true);
        }
    });

    it("donne chaque objet de Noël une seule fois", () => {
        const items = ADVENT_DAYS.flatMap(r => (r.item ? [r.item] : []));
        expect(new Set(items).size).toBe(items.length);
        expect([...items].sort()).toEqual(Object.keys(ADVENT_ITEMS).sort());
    });

    it("ouvre une case de plus chaque jour de décembre jusqu'au 24", () => {
        expect(adventUnlocked("2026-11-30")).toBe(0);
        expect(adventUnlocked("2026-12-01")).toBe(1);
        expect(adventUnlocked("2026-12-06")).toBe(6);
        expect(adventUnlocked("2026-12-24")).toBe(24);
        // les cases oubliées s'ouvrent jusqu'au 31
        expect(adventUnlocked("2026-12-31")).toBe(24);
        expect(adventUnlocked("2027-01-01")).toBe(0);
        expect(adventActive("2026-12-15")).toBe(true);
        expect(adventActive("2027-01-02")).toBe(false);
    });

    it("est le calendrier de 2026 seulement", () => {
        expect(adventUnlocked("2027-12-05")).toBe(0);
        expect(adventActive("2025-12-05")).toBe(false);
        expect(adventEnded("2026-12-31")).toBe(false);
        expect(adventEnded("2027-01-01")).toBe(true);
    });

    it("se montre dans le header du 1er au 25 décembre", () => {
        expect(adventPromoted("2026-11-30")).toBe(false);
        expect(adventPromoted("2026-12-01")).toBe(true);
        expect(adventPromoted("2026-12-25")).toBe(true);
        expect(adventPromoted("2026-12-26")).toBe(false);
    });

    it("ne connaît que les cases 1 à 24", () => {
        expect(adventReward(1)).toEqual({credits: 50});
        expect(adventReward(24)?.item).toBe("anim-noel-neige");
        expect(adventReward(0)).toBeUndefined();
        expect(adventReward(25)).toBeUndefined();
        expect(adventReward(1.5)).toBeUndefined();
    });

    it("ses objets se portent mais ne sont pas vendus", () => {
        expect(shopItem("gradient-noel-sapin")).toEqual({id: "gradient-noel-sapin", kind: "background", price: 0, event: "advent"});
        expect(shopItem("victory-noel")?.kind).toBe("victory-effect");
        // pas dans les succès « Tous les … » de la boutique
        expect(Object.values(shopCategoryItems()).flat().some(id => id in ADVENT_ITEMS)).toBe(false);
    });
});

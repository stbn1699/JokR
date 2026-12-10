import {describe, expect, it} from "vitest";
import {isSeasonItem, SEASON_ITEMS, SEASON_LEVEL_XP, SEASONS, seasonAt, seasonLevel, seasonReward, seasonShade, seasonXpInLevel} from "./seasons.js";
import {patternBackground, shopItem} from "./shop.js";

const winter = SEASONS.find(s => s.id === "hiver-2026")!;

describe("seasonAt", () => {
    it("Hiver 2026 : du 1er décembre au 28 février compris", () => {
        expect(seasonAt("2026-11-30")).toBeUndefined();
        expect(seasonAt("2026-12-01")?.id).toBe("hiver-2026");
        expect(seasonAt("2027-02-28")?.id).toBe("hiver-2026");
        expect(seasonAt("2027-03-01")?.id).not.toBe("hiver-2026");
    });

    it("les saisons ne se chevauchent pas", () => {
        const sorted = [...SEASONS].sort((a, b) => a.start.localeCompare(b.start));
        for (let i = 1; i < sorted.length; i++) expect(sorted[i]!.start > sorted[i - 1]!.end).toBe(true);
    });
});

describe("seasonLevel", () => {
    it("500 XP par niveau, du 1 au 100", () => {
        expect(SEASON_LEVEL_XP).toBe(500);
        expect(seasonLevel(0)).toBe(1);
        expect(seasonLevel(499)).toBe(1);
        expect(seasonLevel(500)).toBe(2);
        expect(seasonLevel(49_499)).toBe(99);
        expect(seasonLevel(49_500)).toBe(100);
        expect(seasonLevel(1_000_000)).toBe(100);
    });

    it("XP dans le niveau, barre pleine au niveau 100", () => {
        expect(seasonXpInLevel(1_250)).toBe(250);
        expect(seasonXpInLevel(60_000)).toBe(500);
    });
});

describe("seasonShade", () => {
    it("une teinte par dizaine, et une teinte à part au niveau 100", () => {
        expect(winter.shades).toHaveLength(10);
        expect(seasonShade(winter, 1)).toBe(winter.shades[0]);
        expect(seasonShade(winter, 9)).toBe(winter.shades[0]);
        expect(seasonShade(winter, 10)).toBe(winter.shades[1]);
        expect(seasonShade(winter, 99)).toBe(winter.shades[9]);
        expect(seasonShade(winter, 100)).toBe(winter.top);
    });
});

describe("seasonReward", () => {
    it("le niveau 1 (départ) ne donne rien, ni un niveau hors du passe", () => {
        expect(seasonReward(winter, 1)).toBeUndefined();
        expect(seasonReward(winter, 101)).toBeUndefined();
    });

    it("un objet tous les 10 niveaux, un tour de roue aux niveaux en 5, 25 crédits sinon", () => {
        expect(seasonReward(winter, 2)).toEqual({credits: 25});
        expect(seasonReward(winter, 5)).toEqual({spins: 1});
        expect(seasonReward(winter, 10)).toEqual({item: "gradient-hiver-nuit"});
        expect(seasonReward(winter, 95)).toEqual({spins: 1});
        expect(seasonReward(winter, 100)).toEqual({item: "anim-hiver-aurore", credits: 1000});
    });

    it("barème validé : ~3 000 crédits, 10 tours et 10 objets sur toute la saison", () => {
        const all = Array.from({length: 99}, (_, i) => seasonReward(winter, i + 2)!);
        expect(all.reduce((n, r) => n + (r.credits ?? 0), 0)).toBe(79 * 25 + 1000);
        expect(all.reduce((n, r) => n + (r.spins ?? 0), 0)).toBe(10);
        expect(new Set(all.map(r => r.item).filter(Boolean)).size).toBe(10);
    });

    it("chaque objet du passe existe et ne s'achète pas", () => {
        for (const id of winter.items) {
            expect(isSeasonItem(id)).toBe(true);
            expect(shopItem(id)).toMatchObject({price: 0, event: "season", kind: SEASON_ITEMS[id as keyof typeof SEASON_ITEMS].kind});
        }
    });

    it("le motif et la couleur du passe se portent comme ceux de la boutique", () => {
        expect(patternBackground("pat:flocons/glacier/nuit")).toEqual({
            pattern: "flocons", colors: ["glacier", "nuit"], needs: ["pattern-flocons", "color-glacier"],
        });
    });
});

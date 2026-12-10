import {describe, expect, it} from "vitest";
import {endedSeasons, isSeasonItem, pendingLevels, SEASON_ITEMS, SEASON_LEVEL_XP, SEASONS, seasonAt, seasonLevel, seasonRarity, seasonReward, seasonShade, seasonXpInLevel} from "./seasons.js";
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

    it("un objet tous les 10 niveaux, et des récompenses qui grossissent à chaque dizaine", () => {
        expect(seasonReward(winter, 2)).toEqual({credits: 15});
        expect(seasonReward(winter, 92)).toEqual({credits: 150});
        expect(seasonReward(winter, 3)).toEqual({xp: 40});
        expect(seasonReward(winter, 98)).toEqual({xp: 220});
        expect(seasonReward(winter, 4)).toEqual({tickets: 1});
        expect(seasonReward(winter, 94)).toEqual({tickets: 4});
        expect(seasonReward(winter, 5)).toEqual({spins: 1});
        expect(seasonReward(winter, 95)).toEqual({spins: 3});
        expect(seasonReward(winter, 9)).toEqual({credits: 40});
        expect(seasonReward(winter, 99)).toEqual({credits: 400});
        expect(seasonReward(winter, 10)).toEqual({item: "gradient-hiver-nuit"});
        expect(seasonReward(winter, 100)).toEqual({item: "anim-hiver-aurore", credits: 2000});
    });

    it("sur toute la saison : ~7 500 crédits, 2 600 XP, 22 tickets, 18 tours et 10 objets", () => {
        const all = Array.from({length: 99}, (_, i) => seasonReward(winter, i + 2)!);
        const sum = (key: "credits" | "xp" | "tickets" | "spins") => all.reduce((n, r) => n + (r[key] ?? 0), 0);
        expect(sum("credits")).toBe(7485);
        expect(sum("xp")).toBe(2600);
        expect(sum("tickets")).toBe(22);
        expect(sum("spins")).toBe(18);
        expect(new Set(all.map(r => r.item).filter(Boolean)).size).toBe(10);
    });

    it("rareté : de commune à mythique, les objets toujours au-dessus", () => {
        expect(seasonRarity(2)).toBe("common");
        expect(seasonRarity(9)).toBe("rare");
        expect(seasonRarity(10)).toBe("rare");
        expect(seasonRarity(45)).toBe("rare");
        expect(seasonRarity(50)).toBe("epic");
        expect(seasonRarity(79)).toBe("legendary");
        expect(seasonRarity(90)).toBe("legendary");
        expect(seasonRarity(100)).toBe("mythic");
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

describe("pendingLevels", () => {
    it("liste les niveaux atteints pas encore récupérés (le niveau 1 n'a pas de récompense)", () => {
        expect(pendingLevels(1, [])).toEqual([]);
        expect(pendingLevels(5, [])).toEqual([2, 3, 4, 5]);
        expect(pendingLevels(5, [2, 4])).toEqual([3, 5]);
        expect(pendingLevels(100, Array.from({length: 98}, (_, i) => i + 2))).toEqual([100]);
    });
});

describe("endedSeasons", () => {
    it("une saison est terminée le lendemain de son dernier jour", () => {
        expect(endedSeasons("2027-02-28").map(s => s.id)).not.toContain("hiver-2026");
        expect(endedSeasons("2027-03-01").map(s => s.id)).toContain("hiver-2026");
    });
});

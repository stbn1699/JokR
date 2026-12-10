import {describe, expect, it} from "vitest";
import {gameXpToNextLevel, levelTier, xpBefore, xpSteps, xpToNextLevel} from "./leveling.ts";

describe("xpToNextLevel", () => {
    it("utilise la même formule que le backend pour le compte : 100 + 108 × niveau", () => {
        expect(xpToNextLevel(1)).toBe(208);
        expect(xpToNextLevel(2)).toBe(316);
        expect(xpToNextLevel(99)).toBe(10792);
    });
});

describe("gameXpToNextLevel", () => {
    it("utilise la même formule que le backend pour les jeux", () => {
        expect(gameXpToNextLevel(1)).toBe(100);
        expect(gameXpToNextLevel(2)).toBe(196);
        expect(gameXpToNextLevel(100)).toBe(2037);
    });
});

describe("levelTier", () => {
    it("pierre, puis cuivre 5, argent 10, or 15, puis une pierre précieuse tous les 10 niveaux", () => {
        expect(levelTier(1)).toBe("stone");
        expect(levelTier(4)).toBe("stone");
        expect(levelTier(5)).toBe("copper");
        expect(levelTier(9)).toBe("copper");
        expect(levelTier(10)).toBe("silver");
        expect(levelTier(15)).toBe("gold");
        expect(levelTier(19)).toBe("gold");
        expect(levelTier(20)).toBe("emerald");
        expect(levelTier(30)).toBe("ruby");
        expect(levelTier(40)).toBe("sapphire");
        expect(levelTier(50)).toBe("amethyst");
        expect(levelTier(60)).toBe("obsidian");
        expect(levelTier(70)).toBe("diamond");
        expect(levelTier(80)).toBe("opal");
        expect(levelTier(99)).toBe("nebula");
        expect(levelTier(100)).toBe("platinum");
        expect(levelTier(250)).toBe("platinum");
    });
});

describe("xpSteps", () => {
    it("une seule étape sans changement de niveau", () => {
        expect(xpSteps(1, 30, 50)).toEqual([{level: 1, from: 30, to: 80, max: 208, levelUp: false}]);
    });

    it("passe au niveau suivant pile au seuil", () => {
        expect(xpSteps(1, 188, 20)).toEqual([
            {level: 1, from: 188, to: 208, max: 208, levelUp: true},
            {level: 2, from: 0, to: 0, max: 316, levelUp: false},
        ]);
    });

    it("enchaîne plusieurs niveaux et garde le surplus (comme le serveur)", () => {
        // 208 (1→2) + 316 (2→3) + 424 (3→4) = 948, il reste 52
        const steps = xpSteps(1, 0, 1000);
        expect(steps.map(s => s.level)).toEqual([1, 2, 3, 4]);
        expect(steps.filter(s => s.levelUp)).toHaveLength(3);
        expect(steps.at(-1)).toEqual({level: 4, from: 0, to: 52, max: xpToNextLevel(4), levelUp: false});
    });

    it("renvoie une étape vide pour un gain nul", () => {
        expect(xpSteps(3, 10, 0)).toEqual([{level: 3, from: 10, to: 10, max: 424, levelUp: false}]);
    });
});

describe("xpBefore", () => {
    it("retire l'XP dans le niveau", () => {
        expect(xpBefore(3, 120, 100)).toEqual({level: 3, xp: 20});
    });

    it("redescend de niveau si le gain l'avait fait monter", () => {
        // niveau 1 → 2 il faut 208 XP : 188 au niveau 1 + 50 = niveau 2 avec 30
        expect(xpBefore(2, 30, 50)).toEqual({level: 1, xp: 188});
    });

    it("ne descend jamais sous le niveau 1", () => {
        expect(xpBefore(1, 10, 500)).toEqual({level: 1, xp: 0});
    });
});

import {describe, expect, it} from "vitest";
import {gameXpToNextLevel, levelTier, xpBefore, xpSteps, xpToNextLevel} from "./leveling.ts";

describe("xpToNextLevel", () => {
    it("utilise la même formule que le backend pour le compte : 100 + 17 × niveau²", () => {
        expect(xpToNextLevel(1)).toBe(117);
        expect(xpToNextLevel(2)).toBe(168);
        expect(xpToNextLevel(99)).toBe(166717);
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
        expect(xpSteps(1, 30, 50)).toEqual([{level: 1, from: 30, to: 80, max: 117, levelUp: false}]);
    });

    it("passe au niveau suivant pile au seuil", () => {
        expect(xpSteps(1, 97, 20)).toEqual([
            {level: 1, from: 97, to: 117, max: 117, levelUp: true},
            {level: 2, from: 0, to: 0, max: 168, levelUp: false},
        ]);
    });

    it("enchaîne plusieurs niveaux et garde le surplus (comme le serveur)", () => {
        // 117 (1→2) + 168 (2→3) + 253 (3→4) + 372 (4→5) = 910, il reste 90
        const steps = xpSteps(1, 0, 1000);
        expect(steps.map(s => s.level)).toEqual([1, 2, 3, 4, 5]);
        expect(steps.filter(s => s.levelUp)).toHaveLength(4);
        expect(steps.at(-1)).toEqual({level: 5, from: 0, to: 90, max: xpToNextLevel(5), levelUp: false});
    });

    it("renvoie une étape vide pour un gain nul", () => {
        expect(xpSteps(3, 10, 0)).toEqual([{level: 3, from: 10, to: 10, max: 253, levelUp: false}]);
    });
});

describe("xpBefore", () => {
    it("retire l'XP dans le niveau", () => {
        expect(xpBefore(3, 120, 100)).toEqual({level: 3, xp: 20});
    });

    it("redescend de niveau si le gain l'avait fait monter", () => {
        // niveau 1 → 2 il faut 117 XP : 97 au niveau 1 + 50 = niveau 2 avec 30
        expect(xpBefore(2, 30, 50)).toEqual({level: 1, xp: 97});
    });

    it("ne descend jamais sous le niveau 1", () => {
        expect(xpBefore(1, 10, 500)).toEqual({level: 1, xp: 0});
    });
});

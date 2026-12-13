import {describe, expect, it} from "vitest";
import {ATTACK_MS, ATTACK_PENALTY_MS, attackKey, attackReward, attackTimeLeft, attackValid, dealQuestion, parseAttackTopics} from "./quizzAttack.js";
import {customMixId} from "./quizzMixes.js";

describe("time attack", () => {
    it("lit la sélection de thèmes", () => {
        expect(parseAttackTopics("all")).toBe("all");
        expect(parseAttackTopics(["marvel", "marvel", "disney"])).toEqual(["marvel", "disney"]);
        expect(parseAttackTopics([])).toBeNull();
        expect(parseAttackTopics(["Pas Bon"])).toBeNull();
        expect(parseAttackTopics("marvel")).toBeNull();
    });

    it("donne la même clé de record pour la même sélection", () => {
        expect(attackKey("all")).toBe("tout");
        expect(attackKey(["marvel"])).toBe("marvel");
        expect(attackKey(["marvel", "disney"])).toBe(attackKey(["disney", "marvel"]));
        expect(attackKey(["marvel", "disney"])).toBe(customMixId(["marvel", "disney"]));
    });

    it("retire 3 secondes par erreur", () => {
        expect(attackTimeLeft(10_000, 0)).toBe(ATTACK_MS - 10_000);
        expect(attackTimeLeft(10_000, 2)).toBe(ATTACK_MS - 10_000 - 2 * ATTACK_PENALTY_MS);
        expect(attackTimeLeft(59_000, 5)).toBe(0);
    });

    it("ne compte que les parties d'une durée normale", () => {
        expect(attackValid(ATTACK_MS, 0)).toBe(true);
        expect(attackValid(ATTACK_MS - 4 * ATTACK_PENALTY_MS, 4)).toBe(true);
        expect(attackValid(5_000, 0)).toBe(false);
        expect(attackValid(5 * 60_000, 0)).toBe(false);
    });

    it("récompense : 1 XP par bonne réponse, 1 crédit toutes les 12", () => {
        expect(attackReward(0)).toEqual({xp: 0, credits: 0});
        expect(attackReward(25)).toEqual({xp: 25, credits: 2});
    });

    it("mélange les réponses en gardant la bonne", () => {
        const q = dealQuestion({id: "abc", topic: "marvel", question: "?", answers: ["juste", "b", "c", "d"]}, () => 0.3);
        expect(q.answers[q.correct]).toBe("juste");
        expect([...q.answers].sort()).toEqual(["b", "c", "d", "juste"]);
        expect(q.key).toBe("q:abc");
    });
});

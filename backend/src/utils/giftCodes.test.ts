import {describe, expect, it} from "vitest";
import {
    GIFT_ALPHABET, GIFT_REWARD_MAX, generateGiftCode, giftCodeRefusal, giftIsEmpty, normalizeGiftCode, validateGiftRewards, validateGiftSettings,
} from "./giftCodes.js";
import {shopItem} from "./shop.js";
import {upgradeItemId, UPGRADES} from "./upgrades.js";

const isItem = (id: string) => !!shopItem(id) && shopItem(id)!.kind !== "upgrade";

describe("codes cadeaux : normalisation", () => {
    it("ignore la casse, les espaces, les tirets, les points et les soulignés", () => {
        expect(normalizeGiftCode("amixem25")).toBe("AMIXEM25");
        expect(normalizeGiftCode("  Amixem 25 ")).toBe("AMIXEM25");
        expect(normalizeGiftCode("a1b2-c3d4")).toBe("A1B2C3D4");
        expect(normalizeGiftCode("A1B2 - C3D4")).toBe("A1B2C3D4");
        expect(normalizeGiftCode("noel_2026.")).toBe("NOEL2026");
    });

    it("enlève les accents", () => {
        expect(normalizeGiftCode("Noël-Été")).toBe("NOELETE");
    });

    it("refuse les autres caractères, les codes trop courts ou trop longs", () => {
        expect(normalizeGiftCode("AB")).toBeNull();
        expect(normalizeGiftCode("A-B")).toBeNull();
        expect(normalizeGiftCode("X".repeat(25))).toBeNull();
        expect(normalizeGiftCode("X".repeat(24))).toBe("X".repeat(24));
        expect(normalizeGiftCode("NOEL!")).toBeNull();
        expect(normalizeGiftCode("<script>")).toBeNull();
        expect(normalizeGiftCode(42)).toBeNull();
        expect(normalizeGiftCode(undefined)).toBeNull();
    });
});

describe("codes cadeaux : génération", () => {
    it("tire un code au format A1B2-C3D4, avec des caractères lisibles", () => {
        for (let i = 0; i < 200; i++) {
            const code = generateGiftCode();
            expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
            expect([...code.replace("-", "")].every(c => GIFT_ALPHABET.includes(c))).toBe(true);
            // se retape tel quel
            expect(normalizeGiftCode(code)).toBe(code.replace("-", ""));
        }
    });

    it("utilise le tirage donné", () => {
        expect(generateGiftCode(() => 0)).toBe("AAAA-AAAA");
        expect(generateGiftCode(n => n - 1)).toBe("9999-9999");
    });

    it("ne contient aucun caractère qui se confond", () => {
        for (const c of "0O1IL UV") expect(GIFT_ALPHABET.includes(c)).toBe(false);
    });
});

describe("codes cadeaux : règles d'utilisation", () => {
    const now = new Date("2026-12-24T20:00:00Z");
    const code = {active: true, expiresAt: null, maxUses: null};

    it("accepte un code actif, sans limite", () => {
        expect(giftCodeRefusal(code, 1000, false, now)).toBeNull();
    });

    it("refuse un code inconnu", () => {
        expect(giftCodeRefusal(undefined, 0, false, now)).toBe("unknown");
    });

    it("refuse un code déjà utilisé par ce compte, même désactivé ou expiré depuis", () => {
        expect(giftCodeRefusal(code, 1, true, now)).toBe("used");
        expect(giftCodeRefusal({...code, active: false}, 1, true, now)).toBe("used");
    });

    it("refuse un code désactivé", () => {
        expect(giftCodeRefusal({...code, active: false}, 0, false, now)).toBe("inactive");
    });

    it("refuse un code expiré, à partir de sa date limite", () => {
        expect(giftCodeRefusal({...code, expiresAt: new Date("2026-12-24T19:59:59Z")}, 0, false, now)).toBe("expired");
        expect(giftCodeRefusal({...code, expiresAt: now}, 0, false, now)).toBe("expired");
        expect(giftCodeRefusal({...code, expiresAt: new Date("2026-12-24T20:00:01Z")}, 0, false, now)).toBeNull();
    });

    it("refuse un code épuisé", () => {
        expect(giftCodeRefusal({...code, maxUses: 3}, 2, false, now)).toBeNull();
        expect(giftCodeRefusal({...code, maxUses: 3}, 3, false, now)).toBe("exhausted");
        expect(giftCodeRefusal({...code, maxUses: 1}, 1, false, now)).toBe("exhausted");
    });
});

describe("codes cadeaux : paramètres", () => {
    it("vérifie les récompenses", () => {
        expect(validateGiftRewards({credits: 500, xp: 0, items: ["gradient-aurore", "gradient-aurore", "victory-noel"]}, isItem))
            .toEqual({ok: true, value: {credits: 500, items: ["gradient-aurore", "victory-noel"]}});
        expect(validateGiftRewards({credits: -5}, isItem).ok).toBe(false);
        expect(validateGiftRewards({credits: 1.5}, isItem).ok).toBe(false);
        expect(validateGiftRewards({credits: GIFT_REWARD_MAX.credits + 1}, isItem).ok).toBe(false);
        expect(validateGiftRewards({items: ["objet-qui-n-existe-pas"]}, isItem)).toEqual({ok: false, error: "Objet inconnu : objet-qui-n-existe-pas"});
        // les améliorations ne se donnent pas
        expect(validateGiftRewards({items: [upgradeItemId(UPGRADES[0]!.id, 1)]}, isItem).ok).toBe(false);
    });

    it("donne des objets de la boutique, du calendrier et du passe", () => {
        expect(validateGiftRewards({items: ["gradient-aurore", "anim-noel-neige", "dice-hiver", "chips:hiver"]}, isItem).ok).toBe(true);
    });

    it("ramène les paramètres à leur forme enregistrée", () => {
        const check = validateGiftSettings({
            note: "  Noël — Maman ", maxUses: "", expiresAt: "2026-12-31T23:00:00.000Z", rewards: {credits: 1000, spins: 3},
            popupTitle: " Joyeux Noël ! ", popupBody: "**Bisous**", popupFormat: "markdown", popupCss: "h2 { color: red }",
        }, isItem);
        expect(check).toEqual({
            ok: true, value: {
                note: "Noël — Maman", maxUses: null, expiresAt: "2026-12-31T23:00:00.000Z", active: true,
                rewards: {credits: 1000, spins: 3}, popupTitle: "Joyeux Noël !", popupBody: "**Bisous**", popupFormat: "markdown",
                popupCss: "h2 { color: red }",
            },
        });
    });

    it("refuse un nombre d'utilisateurs, une date ou un format invalides", () => {
        expect(validateGiftSettings({maxUses: 0}, isItem).ok).toBe(false);
        expect(validateGiftSettings({maxUses: 2.5}, isItem).ok).toBe(false);
        expect(validateGiftSettings({expiresAt: "demain"}, isItem).ok).toBe(false);
        expect(validateGiftSettings({popupFormat: "bbcode"}, isItem).ok).toBe(false);
        expect(validateGiftSettings({active: false}, isItem)).toMatchObject({ok: true, value: {active: false}});
    });

    it("sait si un code ne donne rien", () => {
        expect(giftIsEmpty({})).toBe(true);
        expect(giftIsEmpty({items: []})).toBe(true);
        expect(giftIsEmpty({spins: 1})).toBe(false);
    });
});

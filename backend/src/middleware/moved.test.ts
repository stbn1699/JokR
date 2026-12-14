import {describe, expect, it} from "vitest";
import {isAlwaysServed, readCookie, sameSecret, testCookieValue} from "./moved.js";
import {movedPage, newAddress} from "../utils/movedPage.js";

describe("site déménagé", () => {
    it("laisse passer le healthcheck, ads.txt et ce dont la page a besoin, pas le site", () => {
        expect(isAlwaysServed("/api/ping")).toBe(true);
        expect(isAlwaysServed("/ads.txt")).toBe(true);
        expect(isAlwaysServed("/JosefinSlab.woff2")).toBe(true);
        expect(isAlwaysServed("/")).toBe(false);
        expect(isAlwaysServed("/api/users/me")).toBe(false);
        expect(isAlwaysServed("/assets/index-abc.js")).toBe(false);
    });

    it("lit le cookie de test parmi les autres", () => {
        expect(readCookie("a=1; jokr_test=abc=; b=2", "jokr_test")).toBe("abc=");
        expect(readCookie("a=1", "jokr_test")).toBeUndefined();
        expect(readCookie(undefined, "jokr_test")).toBeUndefined();
    });

    it("le cookie de test dépend des deux secrets", () => {
        const value = testCookieValue("secret-jwt", "cle-de-test-1234");
        expect(value).toBe(testCookieValue("secret-jwt", "cle-de-test-1234"));
        expect(value).not.toBe(testCookieValue("secret-jwt", "autre-cle-123456"));
        expect(value).not.toBe(testCookieValue("autre-jwt", "cle-de-test-1234"));
        expect(sameSecret(value, value)).toBe(true);
        expect(sameSecret(value, "court")).toBe(false);
    });

    it("le bouton garde la page demandée, sans sortir du nouveau site", () => {
        expect(newAddress("https://jokr.in", "/")).toBe("https://jokr.in");
        expect(newAddress("https://jokr.in", "/quizz?theme=1")).toBe("https://jokr.in/quizz?theme=1");
        expect(newAddress("https://jokr.in", "//evil.example")).toBe("https://jokr.in");
    });

    it("la page échappe l'adresse et se signale comme page du site", () => {
        const html = movedPage("https://jokr.in", '/x"><script>alert(1)</script>');
        expect(html).toContain('<meta name="jokr-app"');
        expect(html).not.toContain("<script>alert(1)");
        expect(html).toContain("JokR change d'adresse !");
    });
});

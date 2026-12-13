import {describe, expect, it} from "vitest";
import {markdownToHtml, scopeSelector, splitSelectors} from "./giftMessage.ts";

describe("message des codes cadeaux : Markdown", () => {
    it("met en forme titres, gras, italique, liens et listes", () => {
        expect(markdownToHtml("# Joyeux Noël !")).toBe("<h1>Joyeux Noël !</h1>");
        expect(markdownToHtml("Un **gros** bisou, *vraiment*")).toBe("<p>Un <strong>gros</strong> bisou, <em>vraiment</em></p>");
        expect(markdownToHtml("[JokR](https://jokr.fr)")).toBe('<p><a href="https://jokr.fr">JokR</a></p>');
        expect(markdownToHtml("- un\n- deux")).toBe("<ul><li>un</li><li>deux</li></ul>");
        expect(markdownToHtml("1. un\n2. deux")).toBe("<ol><li>un</li><li>deux</li></ol>");
    });

    it("sépare les paragraphes sur les lignes vides, et garde les retours à la ligne", () => {
        expect(markdownToHtml("Ligne 1\nLigne 2\n\nAutre")).toBe("<p>Ligne 1<br>Ligne 2</p>\n<p>Autre</p>");
    });

    it("laisse le code tel quel", () => {
        expect(markdownToHtml("`**pas gras**`")).toBe("<p><code>**pas gras**</code></p>");
    });

    it("laisse passer les lignes de HTML (assainies ensuite)", () => {
        expect(markdownToHtml('<div class="carte">\nCoucou\n</div>')).toBe('<div class="carte">\n<p>Coucou</p>\n</div>');
    });

    it("ne touche pas aux soulignés au milieu des mots", () => {
        expect(markdownToHtml("mon_code_secret")).toBe("<p>mon_code_secret</p>");
    });
});

describe("message des codes cadeaux : CSS limité à la popup", () => {
    it("sépare les sélecteurs hors des parenthèses", () => {
        expect(splitSelectors("h1, p:is(.a, .b) , li")).toEqual(["h1", "p:is(.a, .b)", "li"]);
    });

    it("préfixe chaque sélecteur par la classe de la popup", () => {
        expect(scopeSelector("h2", ".gift-scope-3")).toBe(".gift-scope-3 h2");
        expect(scopeSelector(":scope", ".gift-scope-3")).toBe(".gift-scope-3");
        expect(scopeSelector("body .carte", ".gift-scope-3")).toBe(".gift-scope-3 .carte");
        expect(scopeSelector(":root", ".gift-scope-3")).toBe(".gift-scope-3");
        expect(scopeSelector("html > p", ".gift-scope-3")).toBe(".gift-scope-3 > p");
        expect(scopeSelector(".body-text", ".gift-scope-3")).toBe(".gift-scope-3 .body-text");
    });
});

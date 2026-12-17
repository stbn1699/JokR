import {describe, expect, it} from "vitest";
import {renderPage, robotsTxt, sitemapXml} from "./seo.js";
import {pageMeta, SEO_GAMES} from "./seoPages.js";

const HTML = `<head>\n<!--seo-->\n<title>JokR</title>\n<!--/seo-->\n</head>`;
const ORIGIN = "https://jokr.example.com";

describe("pageMeta", () => {
    it("donne un titre à chaque jeu, en partie libre, en niveaux et en défi", () => {
        for (const [code, game] of Object.entries(SEO_GAMES)) {
            expect(pageMeta(`/playgame/${code}`).title).toContain(game.name);
            expect(pageMeta(`/niveaux/${code}`).index).toBe(true);
            expect(pageMeta(`/defi/${code}`).title).toContain("du jour");
        }
    });

    it("accepte le / final et le code en minuscules", () => {
        expect(pageMeta("/playgame/SUDOKU/").title).toBe("Sudoku gratuit en ligne – JokR");
        expect(pageMeta("/playgame/sudoku").title).toBe("Sudoku gratuit en ligne – JokR");
    });

    it("garde hors de Google les pages personnelles et inconnues", () => {
        expect(pageMeta("/joueur/Alice").index).toBe(false);
        expect(pageMeta("/niveaux/SUDOKU/12").index).toBe(false);
        expect(pageMeta("/nimporte/quoi").index).toBe(false);
        expect(pageMeta("/playgame/INCONNU").index).toBe(false);
    });
});

describe("renderPage", () => {
    it("écrit le titre, la description et l'image d'aperçu en adresses absolues", () => {
        const html = renderPage(HTML, "/playgame/QUEENS", ORIGIN);
        expect(html).toContain("<title>Queens gratuit en ligne – JokR</title>");
        expect(html).toContain(`<meta property="og:image" content="${ORIGIN}/og-image.png" />`);
        expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/playgame/QUEENS" />`);
        expect(html).not.toContain("<!--seo-->");
    });

    it("ajoute la balise du compte AdSense seulement s'il y en a un", () => {
        expect(renderPage(HTML, "/", ORIGIN, {}, "ca-pub-1234567890123456"))
            .toContain(`<meta name="google-adsense-account" content="ca-pub-1234567890123456" />`);
        expect(renderPage(HTML, "/", ORIGIN)).not.toContain("google-adsense-account");
    });

    it("échappe ce qui vient de l'adresse", () => {
        const html = renderPage(HTML, "/joueur/%3Cscript%3E%22", ORIGIN);
        expect(html).not.toContain("<script>");
        expect(html).toContain("&lt;script&gt;&quot; sur JokR");
        expect(html).toContain(`<meta name="robots" content="noindex" />`);
    });

    it("ajoute le nom du site pour Google sur l'accueil seulement", () => {
        expect(renderPage(HTML, "/", ORIGIN)).toContain("application/ld+json");
        expect(renderPage(HTML, "/defi", ORIGIN)).not.toContain("application/ld+json");
    });
});

describe("résultat partagé", () => {
    it("reprend le temps et le pseudo dans l'aperçu du défi du jour", () => {
        expect(pageMeta("/defi/QUEENS", {temps: "151", de: "Alice"}).title).toBe("Alice a fait 2:31 au Queens du jour : feras-tu mieux ?");
        expect(pageMeta("/defi/TUYAUX", {temps: "60"}).title).toBe("Ton ami·e a fait 1:00 aux Tuyaux du jour : feras-tu mieux ?");
    });

    it("reprend le niveau réussi", () => {
        expect(pageMeta("/niveaux/BOUCLE", {niveau: "42", de: "Bob"}).title).toBe("Bob a réussi le niveau 42 à la Boucle : à ton tour !");
    });

    it("ignore un pseudo ou un nombre invalide", () => {
        expect(pageMeta("/defi/QUEENS", {temps: "151", de: "<b>pirate</b>"}).title).toContain("Ton ami·e");
        expect(pageMeta("/defi/QUEENS", {temps: "abc"}).title).toBe("Queens du jour – JokR");
        expect(pageMeta("/defi/QUEENS", {temps: ["1", "2"]}).title).toBe("Queens du jour – JokR");
    });

    it("garde l'adresse canonique sans les paramètres", () => {
        const html = renderPage(HTML, "/defi/QUEENS", ORIGIN, {temps: "151"});
        expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/defi/QUEENS" />`);
        expect(html).toContain("a fait 2:31 au Queens du jour");
    });
});

describe("robots.txt et sitemap", () => {
    it("pointent vers l'adresse publique", () => {
        expect(robotsTxt(ORIGIN)).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
        const xml = sitemapXml(ORIGIN);
        expect(xml).toContain(`<loc>${ORIGIN}/</loc>`);
        expect(xml).toContain(`<loc>${ORIGIN}/playgame/SUDOKU</loc>`);
        expect(xml).not.toContain("/joueur/");
    });
});

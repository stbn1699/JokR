import {pageMeta, SITE_NAME, sitemapPaths, type ShareQuery} from "./seoPages.js";

/*
 * Référencement et aperçu des liens : balises écrites dans index.html selon l'adresse demandée,
 * robots.txt et sitemap.xml. Les textes de chaque page sont dans seoPages.ts.
 * Dans index.html, tout ce qui est entre <!--seo--> et <!--/seo--> est remplacé.
 */

const SEO_BLOCK = /<!--seo-->[\s\S]*?<!--\/seo-->/;
const OG_IMAGE = "/og-image.png";

function escapeHtml(text: string): string {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Adresse canonique : sans ?query ni / final (sauf l'accueil)
function canonicalPath(path: string): string {
    return path.length > 1 ? path.replace(/\/+$/, "") || "/" : "/";
}

// index.html avec le titre, la description et l'aperçu de la page à cette adresse.
// adsenseClient (ca-pub-…) : balise qui relie le site au compte AdSense, lue par Google à l'examen du site
// (le script AdSense, lui, n'est chargé qu'au moment d'une pub récompensée).
export function renderPage(html: string, path: string, origin: string, query: ShareQuery = {}, adsenseClient: string | null = null): string {
    const meta = pageMeta(path, query);
    const url = origin + canonicalPath(path);
    const title = escapeHtml(meta.title);
    const description = escapeHtml(meta.description);
    const tags = [
        `<title>${title}</title>`,
        `<meta name="description" content="${description}" />`,
        meta.index ? `<link rel="canonical" href="${escapeHtml(url)}" />` : `<meta name="robots" content="noindex" />`,
        `<meta property="og:type" content="website" />`,
        `<meta property="og:site_name" content="${SITE_NAME}" />`,
        `<meta property="og:locale" content="fr_FR" />`,
        `<meta property="og:title" content="${title}" />`,
        `<meta property="og:description" content="${description}" />`,
        `<meta property="og:url" content="${escapeHtml(url)}" />`,
        `<meta property="og:image" content="${origin}${OG_IMAGE}" />`,
        `<meta property="og:image:width" content="1200" />`,
        `<meta property="og:image:height" content="630" />`,
        `<meta property="og:image:alt" content="JokR : Sudoku, mots, logique et quiz" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
    ];
    if (canonicalPath(path) === "/") {
        // Nom du site affiché par Google au-dessus du lien
        const site = {"@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: `${origin}/`, inLanguage: "fr"};
        tags.push(`<script type="application/ld+json">${JSON.stringify(site).replace(/</g, "\\u003c")}</script>`);
    }
    if (adsenseClient) tags.push(`<meta name="google-adsense-account" content="${escapeHtml(adsenseClient)}" />`);
    return html.replace(SEO_BLOCK, tags.join("\n    "));
}

export function robotsTxt(origin: string): string {
    return [
        "User-agent: *",
        "Disallow: /api/",
        "Disallow: /admin",
        "Disallow: /auth/",
        "",
        `Sitemap: ${origin}/sitemap.xml`,
        "",
    ].join("\n");
}

export function sitemapXml(origin: string): string {
    const urls = sitemapPaths().map(path => `  <url><loc>${escapeHtml(origin + path)}</loc></url>`);
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

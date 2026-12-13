/*
 * Message personnalisé des codes cadeaux (popup après validation, aperçu dans la console d'administration) :
 * - markdownToHtml : un petit Markdown (titres, gras, italique, barré, code, liens, images, listes, citations,
 *   séparateurs, paragraphes ; le HTML tapé au milieu passe tel quel, puis il est assaini comme le reste)
 * - sanitizeGiftHtml : ne garde qu'une liste de balises et d'attributs sûrs (pas de scripts, d'iframes, de
 *   formulaires ni de gestionnaires d'événements ; liens et images en http(s) seulement)
 * - scopeGiftCss : préfixe chaque sélecteur du CSS personnalisé par la classe propre au code, pour qu'il ne touche
 *   que sa popup (`:scope`, `html`, `body` et `:root` désignent la popup elle-même ; @import est retiré)
 * Le contenu vient de l'administrateur : assainir protège surtout d'une erreur de copier-coller.
 */

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Mise en forme dans une ligne : code, images, liens, gras, italique, barré
function inline(text: string): string {
    // le code en premier, pour ne rien mettre en forme à l'intérieur
    const codes: string[] = [];
    let out = text.replace(/`([^`]+)`/g, (_, c: string) => {
        codes.push(`<code>${escapeHtml(c)}</code>`);
        return `\uE000${codes.length - 1}\uE000`;
    });
    out = out
        .replace(/!\[([^\]]*)]\(([^)\s]+)\)/g, (_, alt: string, src: string) => `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}">`)
        .replace(/\[([^\]]+)]\(([^)\s]+)\)/g, (_, label: string, href: string) => `<a href="${escapeHtml(href)}">${label}</a>`)
        .replace(/\*\*(.+?)\*\*|__(.+?)__/g, (_, a?: string, b?: string) => `<strong>${a ?? b}</strong>`)
        .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, "$1<em>$2</em>")
        .replace(/(^|[^_\w])_(?!\s)(.+?)_(?!\w)/g, "$1<em>$2</em>")
        .replace(/~~(.+?)~~/g, "<del>$1</del>");
    return out.replace(/\uE000(\d+)\uE000/g, (_, i: string) => codes[Number(i)]!);
}

type Block = { kind: "p" | "ul" | "ol" | "quote"; lines: string[] };

// Markdown → HTML (pas encore assaini)
export function markdownToHtml(markdown: string): string {
    const html: string[] = [];
    let block: Block | null = null;
    const flush = () => {
        if (!block) return;
        if (block.kind === "p") html.push(`<p>${block.lines.map(inline).join("<br>")}</p>`);
        else if (block.kind === "quote") html.push(`<blockquote>${markdownToHtml(block.lines.join("\n"))}</blockquote>`);
        else html.push(`<${block.kind}>${block.lines.map(l => `<li>${inline(l)}</li>`).join("")}</${block.kind}>`);
        block = null;
    };
    const add = (kind: Block["kind"], line: string) => {
        if (block?.kind !== kind) flush();
        block ??= {kind, lines: []};
        block.lines.push(line);
    };

    for (const raw of markdown.replace(/\r\n?/g, "\n").split("\n")) {
        const line = raw.trimEnd();
        let m: RegExpExecArray | null;
        if (!line.trim()) flush();
        else if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) {
            flush();
            html.push(`<h${m[1]!.length}>${inline(m[2]!)}</h${m[1]!.length}>`);
        } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
            flush();
            html.push("<hr>");
        } else if ((m = /^\s*>\s?(.*)$/.exec(line))) add("quote", m[1]!);
        else if ((m = /^\s*[-*+]\s+(.*)$/.exec(line))) add("ul", m[1]!);
        else if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) add("ol", m[1]!);
        // une ligne de HTML seule (<div …>, </div>) n'est pas mise dans un paragraphe
        else if (/^\s*<\/?[a-zA-Z][^>]*>\s*$/.test(line)) {
            flush();
            html.push(line.trim());
        } else add("p", line);
    }
    flush();
    return html.join("\n");
}

// Balises gardées (les autres sont remplacées par leur contenu, sauf DROP_TAGS, retirées avec leur contenu)
const ALLOWED_TAGS = new Set([
    "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "del", "mark", "small", "sub",
    "sup", "span", "div", "section", "blockquote", "ul", "ol", "li", "a", "img", "figure", "figcaption", "table", "thead",
    "tbody", "tfoot", "tr", "th", "td", "code", "pre", "center",
]);
const DROP_TAGS = new Set([
    "script", "style", "iframe", "frame", "frameset", "object", "embed", "applet", "form", "input", "button", "textarea",
    "select", "option", "link", "meta", "base", "svg", "math", "template", "noscript", "audio", "video", "source", "canvas",
]);
const ALLOWED_ATTRS = new Set(["class", "id", "style", "title", "alt", "href", "src", "width", "height", "colspan", "rowspan", "align"]);

const safeUrl = (value: string, image: boolean): boolean => {
    const v = value.trim().toLowerCase();
    if (v.startsWith("http://") || v.startsWith("https://") || v.startsWith("/") || v.startsWith("#")) return true;
    return image ? /^data:image\/(png|jpe?g|gif|webp);/.test(v) : v.startsWith("mailto:");
};

// Ne garde que du HTML sûr (navigateur seulement : utilise DOMParser, qui n'exécute rien)
export function sanitizeGiftHtml(html: string): string {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
    const clean = (node: Element) => {
        for (const child of [...node.children]) {
            const tag = child.tagName.toLowerCase();
            if (DROP_TAGS.has(tag)) {
                child.remove();
                continue;
            }
            clean(child);
            if (!ALLOWED_TAGS.has(tag)) {
                child.replaceWith(...child.childNodes);
                continue;
            }
            for (const attr of [...child.attributes]) {
                const name = attr.name.toLowerCase();
                const ok = ALLOWED_ATTRS.has(name)
                    && (name !== "href" || safeUrl(attr.value, false))
                    && (name !== "src" || safeUrl(attr.value, true))
                    // pas de javascript: ni d'expression() cachés dans un style
                    && (name !== "style" || !/javascript:|expression\s*\(|behavior\s*:/i.test(attr.value));
                if (!ok) child.removeAttribute(attr.name);
            }
            // image dont l'adresse a été retirée : plus rien à montrer
            if (tag === "img" && !child.hasAttribute("src")) {
                child.remove();
                continue;
            }
            if (tag === "a") {
                child.setAttribute("target", "_blank");
                child.setAttribute("rel", "noopener noreferrer");
            }
        }
        // commentaires : retirés
        for (const n of [...node.childNodes]) if (n.nodeType === Node.COMMENT_NODE) n.remove();
    };
    clean(doc.body);
    return doc.body.innerHTML;
}

// Corps du message → HTML sûr
export const giftMessageHtml = (body: string, format: "markdown" | "html"): string =>
    sanitizeGiftHtml(format === "markdown" ? markdownToHtml(body) : body);

// Classe propre à un code (sur la popup) : le CSS personnalisé n'agit que dessous
export const giftScopeClass = (id: number | string) => `gift-scope-${id}`;

// Sépare une liste de sélecteurs sur les virgules qui ne sont pas entre parenthèses (:is(a, b))
export function splitSelectors(list: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let current = "";
    for (const c of list) {
        if (c === "(" || c === "[") depth++;
        if (c === ")" || c === "]") depth--;
        if (c === "," && depth === 0) {
            parts.push(current);
            current = "";
        } else current += c;
    }
    parts.push(current);
    return parts.map(p => p.trim()).filter(Boolean);
}

// Un sélecteur, limité à la popup `.scope`
export function scopeSelector(selector: string, scope: string): string {
    const replaced = selector.replace(/^(:root|html|body|:scope)(?![\w-])/, scope);
    return replaced.startsWith(scope) ? replaced : `${scope} ${selector}`;
}

// Le CSS personnalisé, limité à la popup (navigateur seulement : lu par CSSStyleSheet)
export function scopeGiftCss(css: string, scopeClass: string): string {
    if (!css.trim()) return "";
    const scope = `.${scopeClass}`;
    const sheet = new CSSStyleSheet();
    try {
        // replaceSync ignore @import ; une règle invalide est seulement sautée
        sheet.replaceSync(css);
    } catch {
        return "";
    }
    const walk = (rules: CSSRuleList): string => [...rules].map(rule => {
        if (rule instanceof CSSStyleRule) {
            return `${splitSelectors(rule.selectorText).map(s => scopeSelector(s, scope)).join(", ")} { ${rule.style.cssText} }`;
        }
        if (rule instanceof CSSMediaRule) return `@media ${rule.conditionText} { ${walk(rule.cssRules)} }`;
        if (rule instanceof CSSSupportsRule) return `@supports ${rule.conditionText} { ${walk(rule.cssRules)} }`;
        if (rule instanceof CSSKeyframesRule || rule instanceof CSSFontFaceRule) return rule.cssText;
        return "";
    }).join("\n");
    return walk(sheet.cssRules);
}

import type {RecapJokerId} from "../../../backend/src/utils/recap.ts";

/*
 * Les Jokers du récap : nom, phrase et dessin. Le dessin (chapeau de bouffon et emblème) est un SVG en texte : le même
 * sert à la page et à l'image à partager (dessinée dans un canvas).
 */

type Joker = {
    name: string;
    text: string;
    // couleurs des deux pans du chapeau
    colors: [string, string];
    // emblème, dessiné autour de (100, 82), 40 de large environ
    emblem: string;
};

const INK = "#1b1613";
const GOLD = "#d9a520";

export const JOKERS: Record<RecapJokerId, Joker> = {
    minuit: {
        name: "Joker de minuit", text: "Tu joues quand les autres dorment.", colors: ["#312e81", "#0b3c5d"],
        emblem: `<path d="M108 62a21 21 0 1 0 10 34 17 17 0 0 1-10-34z" fill="${INK}"/><circle cx="117" cy="72" r="3" fill="${GOLD}"/>`,
    },
    aube: {
        name: "Joker de l'aube", text: "Une grille avant que le monde se réveille.", colors: ["#c2410c", "#d97706"],
        emblem: `<path d="M80 94a20 20 0 0 1 40 0z" fill="${INK}"/><path d="M76 101h48M100 60v8M78 70l6 6M122 70l-6 6" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
    },
    metronome: {
        name: "Joker métronome", text: "Presque chaque jour, tu étais là.", colors: ["#7f1d1d", "#1f5c7a"],
        emblem: `<path d="M91 62h18l12 40H79z" fill="${INK}"/><path d="M100 94l13-32" stroke="${GOLD}" stroke-width="4" stroke-linecap="round"/><circle cx="109" cy="72" r="5" fill="${GOLD}"/>`,
    },
    eclair: {
        name: "Joker éclair", text: "Le temps de cligner des yeux, c'est fini.", colors: ["#a16207", "#a8232b"],
        emblem: `<path d="M106 56L80 87h16l-5 21 28-32h-16z" fill="${INK}"/>`,
    },
    fidele: {
        name: "Joker fidèle", text: "Un jeu a pris ton cœur, et il l'a gardé.", colors: ["#a8232b", "#be185d"],
        emblem: `<path d="M100 105C70 85 78 62 90 62c6 0 9 4 10 8 1-4 4-8 10-8 12 0 20 23-10 43z" fill="#a8232b"/>`,
    },
    explorateur: {
        name: "Joker explorateur", text: "Tu as voulu goûter à tous les jeux.", colors: ["#0f766e", "#1f5c7a"],
        emblem: `<circle cx="100" cy="82" r="22" fill="none" stroke="${INK}" stroke-width="5"/><path d="M111 71l-7 16-15 6 7-16z" fill="${INK}"/>`,
    },
    grimpeur: {
        name: "Joker grimpeur", text: "Un niveau, puis le suivant, puis le suivant…", colors: ["#1e3a5f", "#15803d"],
        emblem: `<path d="M74 104l20-36 9 15 6-9 17 30z" fill="${INK}"/><path d="M94 68V54l12 5-12 5" fill="#a8232b" stroke="${INK}" stroke-width="2"/>`,
    },
    savant: {
        name: "Joker savant", text: "Au Quizz, tu avais souvent la réponse.", colors: ["#4c1d95", "#1d4ed8"],
        emblem: `<path d="M100 72c-7-6-16-7-25-6v32c9-1 18 0 25 6 7-6 16-7 25-6V66c-9-1-18 0-25 6z" fill="${INK}"/><path d="M100 74v28" stroke="#f4e5cb" stroke-width="3"/>`,
    },
    flambeur: {
        name: "Joker flambeur", text: "Encore une, juste pour voir.", colors: ["#111827", "#a8232b"],
        emblem: `<rect x="80" y="62" width="40" height="40" rx="9" fill="${INK}"/><g fill="#f4e5cb"><circle cx="90" cy="72" r="4"/><circle cx="110" cy="72" r="4"/><circle cx="100" cy="82" r="4"/><circle cx="90" cy="92" r="4"/><circle cx="110" cy="92" r="4"/></g>`,
    },
    complice: {
        name: "Joker complice", text: "Jouer, c'est mieux avec quelqu'un à battre.", colors: ["#be185d", "#0f766e"],
        emblem: `<g fill="none" stroke-width="6"><circle cx="90" cy="82" r="14" stroke="${INK}"/><circle cx="110" cy="82" r="14" stroke="#a8232b"/></g>`,
    },
    curieux: {
        name: "Joker curieux", text: "Tu commences à peine, et il reste tant à découvrir.", colors: ["#a8232b", "#1f5c7a"],
        emblem: `<circle cx="96" cy="78" r="15" fill="none" stroke="${INK}" stroke-width="6"/><path d="M107 89l13 14" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`,
    },
};

export function jokerSvg(id: RecapJokerId): string {
    const {colors: [left, right], emblem} = JOKERS[id];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 150" width="800" height="600">
<path d="M52 118C40 84 34 62 12 58c22-20 52-8 66 26z" fill="${left}"/><path d="M148 118c12-34 18-56 40-60-22-20-52-8-66 26z" fill="${right}"/>
<path d="M60 118C66 70 78 36 100 20c22 16 34 50 40 98z" fill="#f4e5cb"/><path d="M100 20c22 16 34 50 40 98h-40z" fill="#e3cfab"/>
${emblem}<rect x="46" y="112" width="108" height="20" rx="10" fill="${GOLD}"/>
<g fill="#f0c54a"><circle cx="12" cy="60" r="10"/><circle cx="188" cy="60" r="10"/><circle cx="100" cy="17" r="11"/></g></svg>`;
}

export const jokerImage = (id: RecapJokerId) => `data:image/svg+xml,${encodeURIComponent(jokerSvg(id))}`;

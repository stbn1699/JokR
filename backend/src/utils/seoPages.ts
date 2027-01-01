/*
 * Titre et description de chaque page du site, pour Google et pour l'aperçu des liens (Discord, WhatsApp, X…).
 * Le serveur les écrit dans index.html avant de l'envoyer (ces robots ne lancent pas le JavaScript),
 * et le front les remet à jour quand on change de page (useSeoTitle).
 * Fichier sans import : il est partagé tel quel entre le serveur et le front.
 * Un nouveau jeu s'ajoute dans SEO_GAMES.
 */

export interface PageMeta {
    title: string;
    description: string;
    // false : page personnelle ou trop proche d'une autre, que Google n'a pas à montrer (l'aperçu des liens marche quand même)
    index: boolean;
}

export const SITE_NAME = "JokR";

const HOME: PageMeta = {
    title: "JokR – Sudoku, jeux de logique, mots et quiz gratuits",
    description: "Sudoku, Queens, Mots mêlés, Démineur et 15 autres casse-têtes gratuits en ligne : un défi par jour, "
        + "1000 niveaux par jeu, des classements entre amis et un quiz sur près de 100 thèmes.",
    index: true,
};

// Nom et accroche de chaque puzzle (code du jeu en base → texte)
// at : « au Sudoku », « aux Tuyaux », « à la Boucle » (messages de partage : « J'ai fait 2:31 au Sudoku du jour »)
export const SEO_GAMES: Record<string, { name: string; at: string; pitch: string }> = {
    SUDOKU: {name: "Sudoku", at: "au Sudoku", pitch: "Remplis la grille de 1 à 9 sans répéter un chiffre dans une ligne, une colonne ou un carré."},
    BINERO: {name: "Binero", at: "au Binero", pitch: "Remplis la grille de 0 et de 1 : jamais trois pareils à la suite, autant de chaque dans chaque ligne."},
    RIKUDO: {name: "Rikudo", at: "au Rikudo", pitch: "Place les nombres qui se suivent dans des cases voisines pour tracer un chemin dans la ruche."},
    TECTONIC: {name: "Tectonic", at: "au Tectonic", pitch: "Chaque zone contient les nombres de 1 à sa taille, et deux cases voisines n'ont jamais le même."},
    GALAXIES: {name: "Galaxies", at: "aux Galaxies", pitch: "Découpe la grille en galaxies symétriques autour de leur point."},
    SHIKAKU: {name: "Shikaku", at: "au Shikaku", pitch: "Découpe la grille en rectangles, chacun de la taille du nombre qu'il contient."},
    QUEENS: {name: "Queens", at: "au Queens", pitch: "Une reine par ligne, par colonne et par couleur, sans que deux reines se touchent."},
    TRACE: {name: "Tracé", at: "au Tracé", pitch: "Relie les numéros dans l'ordre par un seul chemin qui passe par toutes les cases."},
    COLORIA: {name: "Coloria", at: "au Coloria", pitch: "Colorie chaque zone sans que deux zones qui se touchent aient la même couleur."},
    TUYAUX: {name: "Tuyaux", at: "aux Tuyaux", pitch: "Tourne les pièces pour que tous les tuyaux forment un seul réseau, sans fuite."},
    LIENS: {name: "Liens", at: "aux Liens", pitch: "Relie chaque paire de lettres sans croiser les lignes, en remplissant toute la grille."},
    BOUCHON: {name: "Bouchon", at: "au Bouchon", pitch: "Fais coulisser les véhicules pour sortir le taxi de l'embouteillage."},
    PATURAGES: {name: "Pâturages", at: "aux Pâturages", pitch: "Découpe le pré en carrés, avec exactement une vache dans chacun."},
    BOUCLE: {name: "Boucle", at: "à la Boucle", pitch: "Trace une seule boucle fermée qui passe par toutes les cases."},
    DEMINEUR: {name: "Démineur", at: "au Démineur", pitch: "Découvre toutes les cases sans tomber sur une mine, en lisant les nombres."},
    MASTERMIND: {name: "Mastermind", at: "au Mastermind", pitch: "Trouve la combinaison de couleurs cachée grâce aux pions bien et mal placés."},
    DEVIMOT: {name: "Devimot", at: "au Devimot", pitch: "Devine le mot caché en quelques essais, grâce aux lettres bien ou mal placées."},
    ECHELLE: {name: "Échelle", at: "à l'Échelle", pitch: "Passe d'un mot à l'autre en changeant une seule lettre à chaque marche."},
    MOTSMELES: {name: "Mots mêlés", at: "aux Mots mêlés", pitch: "Retrouve tous les mots cachés dans la grille de lettres."},
    MOTSACASER: {name: "Mots à caser", at: "aux Mots à caser", pitch: "Place tous les mots de la liste dans la grille, comme des mots croisés sans définitions."},
};

// Pages fixes (chemin exact)
const STATIC_PAGES: Record<string, PageMeta> = {
    "/": HOME,
    "/defi": {
        title: "Défis du jour – JokR",
        description: "Chaque jour, une nouvelle grille pour chaque jeu, la même pour tout le monde : compare ton temps avec tes amis.",
        index: true,
    },
    "/quizz": {
        title: "Quiz de culture générale gratuit – JokR",
        description: "Des milliers de questions sur près de 100 thèmes : cinéma, histoire, sport, sciences… Joue seul ou défie un ami en duel.",
        index: true,
    },
    "/classements": {
        title: "Classements – JokR",
        description: "Les meilleurs joueurs de JokR : saison, défis du jour, niveaux et quiz, entre tous ou entre amis.",
        index: true,
    },
    "/saison": {
        title: "Saison d'hiver – JokR",
        description: "La saison d'hiver de JokR : gagne de l'XP en jouant, monte les niveaux du passe et débloque des récompenses.",
        index: true,
    },
    "/saison/niveaux": {
        title: "Niveaux d'hiver – JokR",
        description: "200 niveaux d'hiver à travers 10 mondes enneigés, avec un boss à la fin de chacun.",
        index: true,
    },
    "/calendrieravent2026": {
        title: "Calendrier de l'Avent 2026 – JokR",
        description: "Une case à ouvrir chaque jour jusqu'au 25 décembre, avec une récompense à la clé.",
        index: false,
    },
    "/recap": {
        title: "Ton récap 2026 – JokR",
        description: "Ton année sur JokR en cartes à jouer : tes grilles, tes jeux préférés, tes défis… et ton Joker.",
        index: false,
    },
    "/nouveautes": {
        title: "Nouveautés – JokR",
        description: "Toutes les nouveautés de JokR, version après version.",
        index: true,
    },
    "/confidentialite": {
        title: "Confidentialité – JokR",
        description: "Les données que JokR garde sur toi, pourquoi, et comment les supprimer.",
        index: true,
    },
    "/credits": {
        title: "Crédits et sources – JokR",
        description: "Les sons, photos, icônes, données et logiciels libres utilisés par JokR, avec leurs auteurs et leurs licences.",
        index: true,
    },
    "/hasard": {
        title: "Jeux de hasard – JokR",
        description: "Plinko, roulette, machines à sous, blackjack, keno et poker, avec des jetons virtuels : aucun argent réel.",
        index: false,
    },
    "/multijoueur": {
        title: "Jeux multijoueur gratuits entre amis – JokR",
        description: "Billard, foot de palets, Yams, Quatre en ligne, morpion, Chromo, poker : crée un salon, envoie le lien et joue en direct avec tes amis, sans compte.",
        index: true,
    },
    "/login": {title: "Connexion – JokR", description: HOME.description, index: false},
    "/register": {title: "Créer un compte – JokR", description: HOME.description, index: false},
    "/lier": {title: "Connecter le jeu – JokR", description: "Valide le code affiché par JokR dans ton lanceur (itch.io…) pour t'y connecter.", index: false},
};

function decodeSegment(segment: string): string {
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
}

/*
 * Résultat partagé (bouton Partager, Services/share.ts), dans l'adresse du lien : /defi/QUEENS?temps=151&de=Alice,
 * /niveaux/SUDOKU?niveau=120&de=Alice. L'aperçu du lien le reprend : « Alice a fait 2:31 au Queens du jour ».
 * L'adresse canonique reste celle sans ces paramètres.
 */
export const SHARE_PARAMS = {seconds: "temps", level: "niveau", player: "de"} as const;
export type ShareQuery = Record<string, unknown>;

// Temps court : "0:45", "2:31", "1:02:45"
export function shortTime(seconds: number): string {
    const total = Math.max(0, Math.floor(seconds));
    const [h, m, s] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
    const pad = (n: number) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function queryNumber(query: ShareQuery, key: string, max: number): number | null {
    const value = query[key];
    if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return null;
    const n = Number(value);
    return n > 0 && n <= max ? n : null;
}

// Pseudo de qui partage : lettres, chiffres, _ . - seulement (on ne laisse pas écrire n'importe quoi dans l'aperçu)
function queryPlayer(query: ShareQuery): string | null {
    const value = query[SHARE_PARAMS.player];
    return typeof value === "string" && /^[\p{L}\p{N}_.-]{1,30}$/u.test(value) ? value : null;
}

// Aperçu d'un résultat partagé, ou null si l'adresse n'en contient pas
function sharedResultMeta(first: string | undefined, game: { name: string; at: string } | undefined, query: ShareQuery): PageMeta | null {
    if (!game) return null;
    const player = queryPlayer(query);
    if (first === "defi") {
        const seconds = queryNumber(query, SHARE_PARAMS.seconds, 24 * 3600);
        if (seconds === null) return null;
        const who = player ?? "Ton ami·e";
        return {
            title: `${who} a fait ${shortTime(seconds)} ${game.at} du jour : feras-tu mieux ?`,
            description: `La même grille de ${game.name} pour tout le monde aujourd'hui. Bats ce temps sur JokR, c'est gratuit.`,
            index: true,
        };
    }
    if (first === "niveaux") {
        const level = queryNumber(query, SHARE_PARAMS.level, 100_000);
        if (level === null) return null;
        return {
            title: `${player ?? "Ton ami·e"} a réussi le niveau ${level} ${game.at} : à ton tour !`,
            description: `1000 niveaux ${game.at}, de plus en plus durs, avec un tutoriel pour débuter. Gratuit sur JokR.`,
            index: true,
        };
    }
    return null;
}

// Titre et description de la page à cette adresse (chemin sans ?query, et ses paramètres) ;
// page inconnue : ceux de l'accueil, hors Google
export function pageMeta(path: string, query: ShareQuery = {}): PageMeta {
    const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
    const fixed = STATIC_PAGES[clean];
    if (fixed) return fixed;

    const parts = clean.split("/").filter(Boolean).map(decodeSegment);
    const [first, second, third] = parts;
    const game = second ? SEO_GAMES[second.toUpperCase()] : undefined;

    if (parts.length === 2) {
        const shared = sharedResultMeta(first, game, query);
        if (shared) return shared;
    }

    if (game && first === "playgame" && parts.length === 2) {
        return {title: `${game.name} gratuit en ligne – JokR`, description: `${game.pitch} Grilles illimitées, sans inscription.`, index: true};
    }
    if (game && first === "niveaux" && parts.length === 2) {
        return {title: `${game.name} : 1000 niveaux – JokR`, description: `${game.pitch} 1000 niveaux de plus en plus durs, avec un tutoriel pour débuter.`, index: true};
    }
    if (game && first === "niveaux" && parts.length === 3 && /^\d+$/.test(third!)) {
        return {title: `${game.name}, niveau ${Number(third)} – JokR`, description: `Arriveras-tu à finir le niveau ${Number(third)} ? ${game.pitch}`, index: false};
    }
    if (game && first === "defi" && parts.length === 2) {
        return {title: `${game.name} du jour – JokR`, description: `La grille de ${game.name} du jour, la même pour tout le monde. ${game.pitch}`, index: true};
    }
    if (game && first === "defi" && parts.length === 3) {
        return {title: `${game.name} du ${third} – JokR`, description: `La grille de ${game.name} du ${third}. ${game.pitch}`, index: false};
    }
    if (first === "joueur" && second && parts.length === 2) {
        return {title: `${second} sur JokR`, description: `Le profil de ${second} sur JokR : niveau, succès et statistiques.`, index: false};
    }
    if (first === "defi-ami") {
        return {title: "On te lance un défi sur JokR !", description: "Un ami te défie sur une grille : fais mieux que son temps.", index: false};
    }
    if (first === "quizz" && second === "duel") {
        return {title: "Duel de quiz sur JokR", description: "Un ami te défie au quiz : réponds aux mêmes questions et fais un meilleur score.", index: false};
    }
    if (first === "multijoueur" && second) {
        return {title: "Rejoins ma partie sur JokR", description: "Une partie t'attend : clique pour la rejoindre.", index: false};
    }
    if (first === "hasard" && second) {
        return {...STATIC_PAGES["/hasard"]!};
    }
    if (first === "quizz") {
        return {...STATIC_PAGES["/quizz"]!, index: false};
    }
    return {...HOME, index: false};
}

// Pages proposées à Google dans le sitemap
export function sitemapPaths(): string[] {
    const fixed = Object.entries(STATIC_PAGES).filter(([, meta]) => meta.index).map(([path]) => path);
    const games = Object.keys(SEO_GAMES).flatMap(code => [`/playgame/${code}`, `/niveaux/${code}`, `/defi/${code}`]);
    return [...fixed, ...games];
}

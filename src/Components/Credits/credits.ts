/*
 * Tout ce que JokR utilise et qui a été fait par d'autres (page /credits).
 * À compléter dès qu'on ajoute un son, une image, une police, des données ou une bibliothèque venus d'ailleurs.
 */

export type Credit = {
    name: string;
    url: string;
    // auteur ou autrice, si ce n'est pas déjà le nom
    by?: string;
    // à quoi ça sert dans JokR
    use: string;
    license: { name: string; url: string };
};

const CC0 = {name: "CC0 (domaine public)", url: "https://creativecommons.org/publicdomain/zero/1.0/deed.fr"};
const CC_BY_SA_4 = {name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/deed.fr"};
const mit = (url: string) => ({name: "MIT", url});

// Enregistrements du billard, du morpion, du quatre en ligne, du Yams et de Chromo (extraits dans src/assets/billard, crayon, glace,
// feu, palets, des et cartes, voir Services/billardSamples.ts, pencilSamples.ts, iceSamples.ts, fireSamples.ts, discSamples.ts, diceSamples.ts et cardSamples.ts)
const freesound = (id: number, by: string, name: string, use: string): Credit =>
    ({name, by, use, url: `https://freesound.org/people/${by}/sounds/${id}/`, license: CC0});

export const SOUNDS: Credit[] = [
    freesound(886454, "harrisonlace", "Billiards Cue Strike x 3", "la queue qui frappe"),
    freesound(350918, "csaszi", "BILLIARD pool shots", "la queue, les billes et les bandes"),
    freesound(62331, "bsumusictech", "Pool balls", "les billes et les bandes"),
    freesound(443067, "AmberdeMeillon", "Pool Table Ball Hit", "les billes et les bandes"),
    freesound(539854, "Za-Games", "billiard ball clack", "les billes"),
    freesound(204187, "reg7783", "pool break", "la casse"),
    freesound(441857, "Yarmonics", "pool ball falling, enregistré par Stuart Bowditch", "les billes qui tombent"),
    freesound(365525, "Caitlin_100", "Potting snooker balls", "les billes qui tombent"),
    freesound(860362, "sokworks", "Pencil Stroke", "les traits de crayon du morpion"),
    freesound(619911, "BJP09", "Crossing off with pencil", "les traits de crayon du morpion"),
    freesound(860361, "sokworks", "Pencil Circle", "les ronds au crayon du morpion"),
    freesound(683677, "B.Harkins", "Pencil Circling on Paper", "les ronds au crayon du morpion"),
    freesound(552453, "MPTSound", "Coin drop.wav", "les pièces du Quatre en ligne"),
    freesound(400116, "The-Sacha-Rush", "Natural Metal Coin Sound 5.wav", "les pièces du Quatre en ligne"),
    freesound(533777, "keatonmarek", "Dropping Single Coin On Floor 5.wav", "les pièces du Quatre en ligne"),
    freesound(886008, "EerieLime", "cookie crunch", "les biscuits du Quatre en ligne"),
    freesound(334210, "WasabiWielder", "Eating Biscuit", "les biscuits du Quatre en ligne"),
    freesound(444786, "ross_sinc", "Cookie Crunch.wav", "les biscuits du Quatre en ligne"),
    freesound(573160, "fleurescence", "wine glass clink", "les pierres précieuses du Quatre en ligne"),
    freesound(745014, "tix99", "Glass Ping", "les pierres précieuses du Quatre en ligne"),
    freesound(560298, "RoyalRose", "Glass Clink1.m4a", "les pierres précieuses du Quatre en ligne"),
    freesound(837694, "Valerie-Vivegnis", "Ice cube falling in glass 5", "les jetons de glace du Quatre en ligne"),
    freesound(15776, "stefanl", "ice_carving", "les signes de glace du morpion qui se taillent"),
    freesound(593623, "Rehanjo", "Skates on Ice", "les signes de glace du morpion qui se taillent"),
    freesound(262635, "j_p_higgins", "Ice Crack 1", "les signes de glace du morpion qui craquent"),
    freesound(624163, "wwstudioswastaken", "ice_cracking_01", "les signes de glace du morpion qui craquent"),
    freesound(264420, "RMSound", "ICICLES breaking series", "la glace du morpion qui se brise"),
    freesound(398448, "brachern", "Match Ignite (No Strike)", "les signes de feu du morpion qui s'enflamment"),
    freesound(256799, "HunteR4708", "Match Ignition 8", "les signes de feu du morpion qui s'enflamment"),
    freesound(524306, "Bertsz", "Match strike", "les signes de feu du morpion qui s'enflamment"),
    freesound(249809, "spookymodem", "Waving Torch", "le souffle des signes de feu du morpion"),
    freesound(475879, "EpicSoundEffects", "ESE - WHOOSH - CALM - Fire Flame", "le souffle des signes de feu du morpion"),
    freesound(244926, "hnhnh", "fire-whoosh", "le trait final des signes de feu du morpion"),
    freesound(422742, "KieranKeegan", "Fire_Crackle_1", "les signes de feu du morpion qui crépitent"),
    freesound(854519, "Oldome", "Dice x3, wooden cup, felt board", "les dés du Yams sur le tapis"),
    freesound(854521, "Oldome", "Dice x3, wooden cup, wooden board", "les dés du Yams secoués, contre le bois et entre eux"),
    freesound(572451, "Vanalosswen", "Percentile Dice Rolling", "les dés du Yams qui se cognent"),
    freesound(719539, "Cultureshock007", "Cards Loose shuffle with drawing and placing a single card", "les cartes de Chromo posées"),
    freesound(842492, "khenshom", "Paper Shuffle and Slide noises", "les cartes de Chromo qui glissent"),
    freesound(196575, "trundlefly", "card flipping", "les cartes de Chromo posées, retournées et mélangées"),
    freesound(856497, "xkeril", "Turning page (heavy paper)", "les cartes de Chromo posées et retournées"),
    freesound(823805, "Right_Kidney", "Riffle shuffle with bridge", "le paquet de Chromo mélangé"),
    freesound(173141, "deameon1427", "tarot-shuffle", "le paquet de Chromo mélangé"),
];

export const IMAGES: Credit[] = [
    {
        name: "Game-icons.net", by: "Lorc, Delapouite et les autres artistes du site", url: "https://game-icons.net/",
        use: "beaucoup d'icônes des jeux, des succès et de la boutique, recolorées",
        license: {name: "CC BY 3.0", url: "https://creativecommons.org/licenses/by/3.0/deed.fr"},
    },
    {
        name: "Font Awesome 5", by: "Fonticons", url: "https://fontawesome.com/", use: "les icônes des boutons et des menus",
        license: {name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/deed.fr"},
    },
    {
        name: "Flat Color Icons", by: "Icons8", url: "https://github.com/icons8/flat-color-icons", use: "quelques icônes de la connexion",
        license: mit("https://opensource.org/license/mit"),
    },
    {
        name: "Ionicons 5", by: "Ionic", url: "https://ionic.io/ionicons", use: "une icône",
        license: mit("https://github.com/ionic-team/ionicons/blob/main/LICENSE"),
    },
    {
        name: "Josefin Slab", by: "Santiago Orozco", url: "https://fonts.google.com/specimen/Josefin+Slab", use: "la police du site",
        license: {name: "SIL Open Font License 1.1", url: "https://openfontlicense.org/"},
    },
];

export const DATA: Credit[] = [
    {
        name: "Lexique 4.10", by: "B. New, C. Pallier et al.", url: "https://www.lexique.org",
        use: "les mots de Devimot, Échelle, Mots mêlés et Mots à caser, triés et transformés en grilles ; les listes qui en sont tirées restent sous la même licence",
        license: CC_BY_SA_4,
    },
    {
        name: "Wikipédia", by: "ses contributrices et contributeurs", url: "https://fr.wikipedia.org/",
        use: "les textes des thèmes du Quizz créés par les joueurs, avec un lien vers l'article sur chaque fiche",
        license: CC_BY_SA_4,
    },
    {name: "Wikidata", url: "https://www.wikidata.org/", use: "une partie des questions du Quizz (capitales, chimie, géographie, littérature, peinture)", license: CC0},
];

export const SOFTWARE: Credit[] = [
    {name: "React", by: "Meta", url: "https://react.dev/", use: "l'interface", license: mit("https://github.com/facebook/react/blob/main/LICENSE")},
    {name: "React Router", by: "Remix Software", url: "https://reactrouter.com/", use: "les pages", license: mit("https://github.com/remix-run/react-router/blob/main/LICENSE.md")},
    {name: "React Icons", by: "kamijin_fanta", url: "https://react-icons.github.io/react-icons/", use: "les icônes citées plus haut", license: mit("https://github.com/react-icons/react-icons/blob/master/LICENSE")},
    {name: "three.js", by: "mrdoob et al.", url: "https://threejs.org/", use: "la 3D", license: mit("https://github.com/mrdoob/three.js/blob/dev/LICENSE")},
    {name: "cannon-es", by: "Stefan Hedman et pmndrs", url: "https://github.com/pmndrs/cannon-es", use: "les dés du Yams qui roulent", license: mit("https://github.com/pmndrs/cannon-es/blob/master/LICENSE")},
    {name: "Express", by: "TJ Holowaychuk et al.", url: "https://expressjs.com/", use: "le serveur", license: mit("https://github.com/expressjs/express/blob/master/LICENSE")},
    {name: "Kysely", by: "Sami Koskimäki", url: "https://kysely.dev/", use: "les requêtes à la base de données", license: mit("https://github.com/kysely-org/kysely/blob/master/LICENSE")},
    {name: "PostgreSQL", by: "PostgreSQL Global Development Group", url: "https://www.postgresql.org/", use: "la base de données", license: {name: "PostgreSQL License", url: "https://www.postgresql.org/about/licence/"}},
];

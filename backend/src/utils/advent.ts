/*
 * Calendrier de l'avent 2026 (événement de décembre) : 24 cases, une de plus à ouvrir chaque jour du 1er au 24 décembre
 * (le jour change à minuit, heure de Paris). Une case du jour pas ouverte peut l'être plus tard, jusqu'au 31 décembre.
 * La page (/calendrieravent2026) reste ouverte après l'événement (cases ouvertes visibles), mais son bouton du header
 * et la popup d'annonce disparaissent après le 25 décembre.
 * Chaque case donne des crédits, de l'XP et/ou un objet de Noël pour la personnalisation (fonds, effet de victoire),
 * qu'on ne trouve pas dans la boutique. Les administrateurs ouvrent les cases qu'ils veulent, quand ils veulent.
 *
 * Commun au serveur (gains) et au site (page du calendrier, boutique). Les cases sont enregistrées avec l'année
 * (ADVENT_YEAR) : un calendrier d'une autre année aura le sien.
 */

// Année du calendrier
export const ADVENT_YEAR = 2026;
const DECEMBER = `${ADVENT_YEAR}-12`;
// Dernier jour (compris) où le bouton du header et la popup d'annonce se montrent
export const ADVENT_PROMO_END = `${DECEMBER}-25`;

// Ce que donne une case
export type AdventReward = { credits?: number; xp?: number; item?: string };

// Objets de Noël (identifiants des objets de la boutique, mais pas en vente) et leur sorte
export const ADVENT_ITEMS = {
    "gradient-noel-sapin": "background",
    "gradient-noel-givre": "background",
    "gradient-noel-houx": "background",
    "gradient-noel-sucre": "background",
    "gradient-noel-reveillon": "background",
    "anim-noel-guirlande": "background",
    "anim-noel-neige": "background",
    "victory-noel": "victory-effect",
} as const satisfies Record<string, "background" | "victory-effect">;

export type AdventItemId = keyof typeof ADVENT_ITEMS;

export const isAdventItem = (id: unknown): id is AdventItemId => typeof id === "string" && Object.hasOwn(ADVENT_ITEMS, id);

// Crédits donnés à la place d'un objet de Noël déjà possédé (calendrier d'une année d'avant)
export const ADVENT_ITEM_FALLBACK = 150;

export const ADVENT_DAY_COUNT = 24;

// Case n (1 à 24) : ADVENT_DAYS[n - 1]. La dernière est la plus belle.
export const ADVENT_DAYS: readonly AdventReward[] = [
    {credits: 50},
    {xp: 100},
    {item: "gradient-noel-sapin"},
    {credits: 75},
    {xp: 150},
    // Saint-Nicolas
    {credits: 100},
    {item: "gradient-noel-givre"},
    {xp: 200},
    {credits: 125},
    {item: "victory-noel"},
    {xp: 200},
    {credits: 150},
    {item: "gradient-noel-houx"},
    {xp: 250},
    {credits: 200},
    {item: "anim-noel-guirlande"},
    {xp: 300},
    {credits: 250},
    {item: "gradient-noel-sucre"},
    {credits: 100, xp: 300},
    {credits: 300},
    {item: "gradient-noel-reveillon"},
    {xp: 400},
    {item: "anim-noel-neige", credits: 500, xp: 500},
];

export const adventReward = (day: number): AdventReward | undefined =>
    Number.isInteger(day) && day >= 1 && day <= ADVENT_DAY_COUNT ? ADVENT_DAYS[day - 1] : undefined;

// Les cases s'ouvrent-elles ce jour-là (date AAAA-MM-JJ, heure de Paris) ? Tout le mois de décembre 2026
export const adventActive = (date: string): boolean => date.startsWith(DECEMBER);

// Calendrier fini (après le 31 décembre 2026) : la page montre encore les cases ouvertes
export const adventEnded = (date: string): boolean => date > `${DECEMBER}-31`;

// Bouton du header et popup d'annonce : du 1er au 25 décembre 2026
export const adventPromoted = (date: string): boolean => date >= `${DECEMBER}-01` && date <= ADVENT_PROMO_END;

// Nombre de cases ouvrables ce jour-là : 0 hors de décembre 2026, le jour du mois jusqu'au 24, puis les 24
export function adventUnlocked(date: string): number {
    if (!adventActive(date)) return 0;
    return Math.min(Number(date.slice(8, 10)), ADVENT_DAY_COUNT);
}

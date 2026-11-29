/*
 * Yams (onglet Multijoueur), de 2 à 6 joueurs, chacun son tour.
 * - Un tour : jusqu'à 3 lancers de 5 dés ; entre deux lancers on garde les dés qu'on veut (les autres sont relancés).
 * - Après au moins un lancer, on inscrit le résultat dans une case vide de sa feuille (0 si la combinaison n'y est pas).
 * - Feuille : 1 à 6 (somme des dés de ce chiffre), +35 si ce haut fait 63 ou plus ; Brelan et Carré (somme des 5 dés),
 *   Full 25, Petite suite (4 qui se suivent) 30, Grande suite 40, Yams (5 identiques) 50, Chance (somme des 5 dés).
 * - La partie finit quand toutes les feuilles sont remplies ; le plus gros total gagne.
 * Qui commence change à chaque partie. Fonctions pures (aussi lues par le site pour l'aperçu des points) : le hasard
 * passe par `random` (tirage du serveur, ou suite fixe dans les tests).
 */

export const YAMS_CATEGORIES = [
    "ones", "twos", "threes", "fours", "fives", "sixes",
    "brelan", "carre", "full", "petite", "grande", "yams", "chance",
] as const;

export type YamsCategory = typeof YAMS_CATEGORIES[number];
export type YamsSheet = Record<YamsCategory, number | null>;

export const YAMS_UPPER: YamsCategory[] = ["ones", "twos", "threes", "fours", "fives", "sixes"];
export const YAMS_BONUS_AT = 63;
export const YAMS_BONUS = 35;
export const YAMS_ROLLS = 3;

export type YamsState = {
    // valeurs 1 à 6 ; 0 tant que le joueur n'a pas lancé ce tour-ci
    dice: number[];
    // dés gardés pour le prochain lancer
    kept: boolean[];
    rollsLeft: number;
    // nombre de lancers depuis le début (pour animer les dés qui roulent)
    rolls: number;
    turn: number;
    sheets: YamsSheet[];
    // dernière case remplie (pour la montrer)
    last: { seat: number; category: YamsCategory } | null;
    over: boolean;
};

export type YamsMove = { roll: true } | { keep: number } | { score: YamsCategory };

const emptySheet = (): YamsSheet => Object.fromEntries(YAMS_CATEGORIES.map(c => [c, null])) as YamsSheet;

export function yamsStart(round: number, players: number): YamsState {
    return {
        dice: [0, 0, 0, 0, 0], kept: [false, false, false, false, false], rollsLeft: YAMS_ROLLS, rolls: 0,
        turn: round % players, sheets: Array.from({length: players}, emptySheet), last: null, over: false,
    };
}

// Points de la combinaison `category` avec ces dés
export function yamsPoints(dice: number[], category: YamsCategory): number {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const d of dice) counts[d]!++;
    const sum = dice.reduce((a, b) => a + b, 0);
    const most = Math.max(...counts);
    const has = (...faces: number[]) => faces.every(f => counts[f]! > 0);
    const upper = YAMS_UPPER.indexOf(category);
    if (upper >= 0) return counts[upper + 1]! * (upper + 1);
    switch (category) {
        case "brelan": return most >= 3 ? sum : 0;
        case "carre": return most >= 4 ? sum : 0;
        case "full": return counts.includes(3) && counts.includes(2) ? 25 : 0;
        case "petite": return has(1, 2, 3, 4) || has(2, 3, 4, 5) || has(3, 4, 5, 6) ? 30 : 0;
        case "grande": return has(1, 2, 3, 4, 5) || has(2, 3, 4, 5, 6) ? 40 : 0;
        case "yams": return most === 5 ? 50 : 0;
        default: return sum;
    }
}

export function yamsUpper(sheet: YamsSheet): number {
    return YAMS_UPPER.reduce((a, c) => a + (sheet[c] ?? 0), 0);
}

export function yamsTotal(sheet: YamsSheet): number {
    const upper = yamsUpper(sheet);
    const lower = YAMS_CATEGORIES.filter(c => !YAMS_UPPER.includes(c)).reduce((a, c) => a + (sheet[c] ?? 0), 0);
    return upper + (upper >= YAMS_BONUS_AT ? YAMS_BONUS : 0) + lower;
}

const isCategory = (v: unknown): v is YamsCategory => typeof v === "string" && (YAMS_CATEGORIES as readonly string[]).includes(v);

// Action de la place `seat` : lancer, garder / lâcher un dé, inscrire un score ; null si l'action est refusée
export function yamsPlay(s: YamsState, seat: number, move: unknown, random: (max: number) => number): YamsState | null {
    if (s.over || seat !== s.turn || typeof move !== "object" || move === null) return null;
    const m = move as Record<string, unknown>;
    const rolled = s.rollsLeft < YAMS_ROLLS;

    if (m.roll === true) {
        if (s.rollsLeft === 0) return null;
        const dice = s.dice.map((d, i) => rolled && s.kept[i] ? d : random(6) + 1);
        return {...s, dice, rollsLeft: s.rollsLeft - 1, rolls: s.rolls + 1};
    }

    if (typeof m.keep === "number") {
        const i = m.keep;
        if (!rolled || s.rollsLeft === 0 || !Number.isInteger(i) || i < 0 || i > 4) return null;
        return {...s, kept: s.kept.map((k, j) => j === i ? !k : k)};
    }

    if (isCategory(m.score)) {
        const category = m.score;
        if (!rolled || s.sheets[seat]![category] !== null) return null;
        const sheets = s.sheets.map((sheet, j) => j === seat ? {...sheet, [category]: yamsPoints(s.dice, category)} : sheet);
        const over = sheets.every(sheet => YAMS_CATEGORIES.every(c => sheet[c] !== null));
        return {
            ...s, sheets, over, last: {seat, category},
            turn: over ? s.turn : (s.turn + 1) % s.sheets.length,
            dice: [0, 0, 0, 0, 0], kept: [false, false, false, false, false], rollsLeft: YAMS_ROLLS,
        };
    }
    return null;
}

// Place de chaque joueur une fois la partie finie (1 : plus gros total, ex æquo possibles), null avant
export function yamsRanks(s: YamsState): number[] | null {
    if (!s.over) return null;
    const totals = s.sheets.map(yamsTotal);
    return totals.map(t => 1 + totals.filter(o => o > t).length);
}

/*
 * Yams (onglet Multijoueur), de 2 à 6 joueurs, chacun son tour.
 * - Un tour : jusqu'à 3 lancers de 5 dés ; entre deux lancers on garde les dés qu'on veut (les autres sont relancés).
 * - Après au moins un lancer, on inscrit le résultat dans une case vide de sa feuille (0 si la combinaison n'y est pas).
 * - Feuille : 1 à 6 (somme des dés de ce chiffre), +35 si ce haut fait 63 ou plus ; Brelan et Carré (somme des 5 dés),
 *   Full 25, Petite suite (4 qui se suivent) 30, Grande suite 40, Yams (5 identiques) 50, Chance (somme des 5 dés).
 * - La partie finit quand toutes les feuilles sont remplies ; le plus gros total gagne.
 * Réglages (gameSettings.ts) : cases à remplir dans l'ordre (descendante, montante), feuille éclair de 6 cases, nombre de
 * lancers, bonus du haut, +100 par Yams supplémentaire. Ils sont gardés dans l'état (`rules`).
 * Qui commence change à chaque partie. Fonctions pures (aussi lues par le site pour l'aperçu des points) : le hasard
 * passe par `random` (tirage du serveur, ou suite fixe dans les tests).
 * - Sur le serveur, les dés sont lancés pour de vrai (`thrower`, physique de yamsThrow.ts) : la valeur de chaque dé est
 *   la face du dessus où il s'arrête. Le lancer enregistré (`throw`) est rejoué par le site, et la pose de chaque dé
 *   (`poses`) dit où il est posé sur le tapis.
 */

import {defaultSettings, type SettingsOf} from "./gameSettings.js";
import {type DicePose, freeSpot, rackPose, type YamsThrow} from "./yamsDice.js";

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

// Feuille éclair : 6 cases, sans le haut
const QUICK: YamsCategory[] = ["brelan", "carre", "full", "grande", "yams", "chance"];

export type YamsRules = {
    // cases de la feuille, dans l'ordre affiché
    categories: readonly YamsCategory[];
    // ordre imposé : 1 de haut en bas, -1 de bas en haut, 0 libre
    order: 0 | 1 | -1;
    rolls: number;
    // points du bonus du haut (0 : aucun) et de chaque Yams supplémentaire
    bonus: number;
    extra: number;
};

export function yamsRules(settings: Omit<SettingsOf<"yams">, "first"> = defaultSettings("yams")): YamsRules {
    const quick = settings.variant === "eclair";
    return {
        categories: quick ? QUICK : YAMS_CATEGORIES,
        order: settings.variant === "descendante" ? 1 : settings.variant === "montante" ? -1 : 0,
        rolls: Number(settings.rolls), bonus: quick ? 0 : Number(settings.bonus), extra: Number(settings.extra),
    };
}

export type YamsState = {
    rules: YamsRules;
    // Yams supplémentaires de chaque joueur
    extras: number[];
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
    // dernier lancer (rejoué par le site) et pose de chaque dé sur le tapis ; absents sans physique (tests)
    throw?: YamsThrow | null;
    poses?: DicePose[] | null;
    // dernière action (les robots attendent la fin du lancer pour jouer)
    lastMove?: "roll" | "keep" | "score";
};

// Lanceur de dés : lance les dés `thrown` (les dés `kept` sont rangés à ces poses) ; `random` : le hasard (0 à 1)
export type DiceThrower = {
    throw: (thrown: number[], kept: { i: number; pose: DicePose }[]) => { values: number[]; poses: DicePose[]; frames: number[] };
    random: () => number;
};

export type YamsMove = { roll: true } | { keep: number } | { score: YamsCategory };

const emptySheet = (): YamsSheet => Object.fromEntries(YAMS_CATEGORIES.map(c => [c, null])) as YamsSheet;

export function yamsStart(round: number, players: number, rules: YamsRules = yamsRules()): YamsState {
    return {
        rules, extras: Array<number>(players).fill(0),
        dice: [0, 0, 0, 0, 0], kept: [false, false, false, false, false], rollsLeft: rules.rolls, rolls: 0,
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

export function yamsTotal(sheet: YamsSheet, bonus = YAMS_BONUS): number {
    const upper = yamsUpper(sheet);
    const lower = YAMS_CATEGORIES.filter(c => !YAMS_UPPER.includes(c)).reduce((a, c) => a + (sheet[c] ?? 0), 0);
    return upper + (upper >= YAMS_BONUS_AT ? bonus : 0) + lower;
}

// Total de la place `seat`, bonus et Yams supplémentaires compris
export const yamsSeatTotal = (s: YamsState, seat: number) => yamsTotal(s.sheets[seat]!, s.rules.bonus) + s.extras[seat]! * s.rules.extra;

// Cases que la place `seat` peut remplir maintenant (ordre imposé : une seule)
export function yamsOpen(s: YamsState, seat: number): YamsCategory[] {
    const free = s.rules.categories.filter(c => s.sheets[seat]![c] === null);
    return s.rules.order === 0 ? free : s.rules.order === 1 ? free.slice(0, 1) : free.slice(-1);
}

const isCategory = (v: unknown): v is YamsCategory => typeof v === "string" && (YAMS_CATEGORIES as readonly string[]).includes(v);

// Action de la place `seat` : lancer, garder / lâcher un dé, inscrire un score ; null si l'action est refusée
export function yamsPlay(s: YamsState, seat: number, move: unknown, random: (max: number) => number, thrower?: DiceThrower): YamsState | null {
    if (s.over || seat !== s.turn || typeof move !== "object" || move === null) return null;
    const m = move as Record<string, unknown>;
    const rolled = s.rollsLeft < s.rules.rolls;

    if (m.roll === true) {
        if (s.rollsLeft === 0) return null;
        const next = {...s, rollsLeft: s.rollsLeft - 1, rolls: s.rolls + 1, lastMove: "roll" as const};
        if (!thrower) return {...next, dice: s.dice.map((d, i) => rolled && s.kept[i] ? d : random(6) + 1)};
        const indices = s.dice.map((_, i) => i);
        const kept = indices.filter(i => rolled && s.kept[i]);
        const thrown = indices.filter(i => !kept.includes(i));
        const result = thrower.throw(thrown, kept.map(i => ({i, pose: rackPose(i, s.dice[i]!)})));
        const dice = [...s.dice];
        const poses: DicePose[] = s.poses ? [...s.poses] : indices.map(() => []);
        thrown.forEach((i, k) => {
            dice[i] = result.values[k]!;
            poses[i] = result.poses[k]!;
        });
        // un dé gardé reprendra une place libre sur le tapis si on le rend
        for (const i of kept) poses[i] = freeSpot([...thrown, ...kept.filter(j => j < i)].map(j => poses[j]!), dice[i]!, thrower.random);
        return {...next, dice, poses, throw: {id: next.rolls, dice: thrown, frames: result.frames}};
    }

    if (typeof m.keep === "number") {
        const i = m.keep;
        if (!rolled || s.rollsLeft === 0 || !Number.isInteger(i) || i < 0 || i > 4) return null;
        return {...s, kept: s.kept.map((k, j) => j === i ? !k : k), lastMove: "keep"};
    }

    if (isCategory(m.score)) {
        const category = m.score;
        if (!rolled || !yamsOpen(s, seat).includes(category)) return null;
        // un Yams de plus, alors que la case Yams est déjà à 50
        const again = s.rules.extra > 0 && s.sheets[seat]!.yams === 50 && yamsPoints(s.dice, "yams") === 50;
        const extras = s.extras.map((n, j) => j === seat && again ? n + 1 : n);
        const sheets = s.sheets.map((sheet, j) => j === seat ? {...sheet, [category]: yamsPoints(s.dice, category)} : sheet);
        const over = sheets.every(sheet => s.rules.categories.every(c => sheet[c] !== null));
        return {
            ...s, sheets, extras, over, last: {seat, category},
            turn: over ? s.turn : (s.turn + 1) % s.sheets.length,
            dice: [0, 0, 0, 0, 0], kept: [false, false, false, false, false], rollsLeft: s.rules.rolls,
            throw: null, poses: null, lastMove: "score",
        };
    }
    return null;
}

// Place de chaque joueur une fois la partie finie (1 : plus gros total, ex æquo possibles), null avant
export function yamsRanks(s: YamsState): number[] | null {
    if (!s.over) return null;
    const totals = s.sheets.map((_, seat) => yamsSeatTotal(s, seat));
    return totals.map(t => 1 + totals.filter(o => o > t).length);
}

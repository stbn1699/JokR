import {YAMS_BONUS_AT, YAMS_UPPER, type YamsCategory, yamsOpen, yamsPoints, type YamsSheet, type YamsState, yamsUpper} from "../yams.js";
import {pick, type Random} from "./levels.js";

/*
 * Robot du Yams. Une action à la fois (lancer, garder ou lâcher un dé, inscrire), pour que les autres voient ses choix.
 * - Débutant : ne garde rien, s'arrête de lancer au hasard, inscrit dans une case au hasard
 * - Facile : garde les dés de la valeur la plus fréquente, inscrit dans la case qui rapporte le plus de points
 * - Moyen : vise aussi les suites, et choisit sa case par rapport à ce qu'elle rapporte d'habitude
 * - Difficile et Expert : calculent, pour chaque façon de garder les dés, le meilleur résultat attendu au lancer
 *   suivant ; l'Expert tient aussi compte du bonus du haut de la feuille
 */

// Ce que rapporte une case en moyenne dans une partie : inscrire moins, c'est « gâcher » la case
const BASELINE: Record<YamsCategory, number> = {
    ones: 2, twos: 5, threes: 8, fours: 11, fives: 14, sixes: 17,
    brelan: 17, carre: 8, full: 14, petite: 20, grande: 14, yams: 6, chance: 22,
};

// Ce que le robot regarde : sa feuille, les cases qu'il peut remplir (une seule si l'ordre est imposé), le bonus du haut
type Goal = { sheet: YamsSheet; free: YamsCategory[]; bonus: number };

// Intérêt d'inscrire ces dés dans la case `c`
function value(dice: number[], c: YamsCategory, {sheet, bonus}: Goal, level: number): number {
    const points = yamsPoints(dice, c);
    if (level <= 2) return points;
    let v = points - BASELINE[c];
    const face = YAMS_UPPER.indexOf(c) + 1;
    // Expert : un haut de feuille à 3 dés par case mène au bonus
    if (level >= 5 && face > 0 && yamsUpper(sheet) < YAMS_BONUS_AT) v += (points - 3 * face) * (bonus / YAMS_BONUS_AT) * 2;
    return v;
}

function bestCategory(dice: number[], goal: Goal, level: number): { category: YamsCategory; value: number } {
    let best = {category: goal.free[0]!, value: -Infinity};
    for (const c of goal.free) {
        const v = value(dice, c, goal, level);
        if (v > best.value) best = {category: c, value: v};
    }
    return best;
}

const counts = (dice: number[]) => {
    const n = [0, 0, 0, 0, 0, 0, 0];
    for (const d of dice) n[d]!++;
    return n;
};

// Dés à garder (masque) selon le niveau
function keepMask(dice: number[], goal: Goal, level: number): boolean[] {
    if (level <= 3) {
        const n = counts(dice);
        // Moyen : 4 valeurs qui se suivent → on garde la suite
        if (level === 3) {
            for (const run of [[2, 3, 4, 5, 6], [1, 2, 3, 4, 5], [3, 4, 5, 6], [2, 3, 4, 5], [1, 2, 3, 4]]) {
                if (run.every(f => n[f]! > 0)) {
                    const used = new Set<number>();
                    return dice.map(d => run.includes(d) && !used.has(d) && !!used.add(d));
                }
            }
        }
        // la valeur la plus fréquente (la plus forte en cas d'égalité)
        let face = 6;
        for (let f = 6; f >= 1; f--) if (n[f]! > n[face]!) face = f;
        return dice.map(d => d === face);
    }
    // Difficile, Expert : on essaie les 32 façons de garder et on calcule la moyenne du meilleur résultat après relance
    // (le meilleur résultat ne dépend que des valeurs tirées, pas de leur ordre : 252 cas, gardés en mémoire)
    const memo = new Map<string, number>();
    const bestValueOf = (next: number[]) => {
        const key = [...next].sort().join("");
        let v = memo.get(key);
        if (v === undefined) {
            v = bestCategory(next, goal, level).value;
            memo.set(key, v);
        }
        return v;
    };
    let best: boolean[] = dice.map(() => true);
    let bestValue = -Infinity;
    for (let mask = 0; mask < 32; mask++) {
        const keep = dice.map((_, i) => (mask & (1 << i)) !== 0);
        const rerolled = keep.filter(k => !k).length;
        let total = 0;
        const outcomes = 6 ** rerolled;
        for (let o = 0; o < outcomes; o++) {
            let rest = o;
            const next = dice.map((d, i) => {
                if (keep[i]) return d;
                const face = rest % 6 + 1;
                rest = Math.floor(rest / 6);
                return face;
            });
            total += bestValueOf(next);
        }
        const avg = total / outcomes;
        if (avg > bestValue + 1e-9) {
            bestValue = avg;
            best = keep;
        }
    }
    return best;
}

export function yamsBot(s: YamsState, level: number, random: Random): unknown {
    const goal: Goal = {sheet: s.sheets[s.turn]!, free: yamsOpen(s, s.turn), bonus: s.rules.bonus};
    const rolled = s.rollsLeft < s.rules.rolls;
    if (!rolled) return {roll: true};

    if (level === 1) {
        if (s.rollsLeft > 0 && random(10) < 6) return {roll: true};
        return {score: pick(goal.free, random)};
    }
    if (s.rollsLeft === 0) return {score: bestCategory(s.dice, goal, level).category};

    const keep = keepMask(s.dice, goal, level);
    // tout est gardé : relancer ne sert à rien, on inscrit
    if (keep.every(k => k)) return {score: bestCategory(s.dice, goal, level).category};
    const toggle = keep.findIndex((k, i) => k !== s.kept[i]);
    if (toggle >= 0) return {keep: toggle};
    return {roll: true};
}

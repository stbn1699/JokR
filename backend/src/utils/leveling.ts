/*
 * Règles de progression (niveau / XP) du niveau joueur (compte) et du niveau par jeu.
 * Le front utilise les mêmes formules pour afficher les barres d'XP (src/Services/leveling.ts).
 */

/*
 * Niveau du compte : jamais remis à zéro, il donne le contour de profil (un palier tous les 10 niveaux).
 *   XP pour passer du niveau n au suivant = 100 + 17 × n²
 *   niveau 1 → 2 : 117 XP, niveau 10 : 1 800, niveau 50 : 42 600, niveau 99 : 166 717
 * Rapide au début, très dure à la fin. Calibrée sur les joueurs les plus assidus (~6 000 XP par jour) : niveau 100 en
 * ~2,5 ans. Un joueur du quotidien (~600 XP par jour) atteint le niveau 10 en ~10 jours et le 20 en ~2,5 mois.
 * À garder identique côté serveur et côté navigateur (et dans la migration 1.0.84).
 */
export const ACCOUNT_XP_BASE = 100;
export const ACCOUNT_XP_FACTOR = 17;

export function accountXpToNext(level: number): number {
    return ACCOUNT_XP_BASE + ACCOUNT_XP_FACTOR * level * level;
}

/*
 * Niveau par jeu : l'XP demandée monte vite au début puis se stabilise vers ~2050.
 *   XP pour passer du niveau n au suivant = ceil(2050 × (1 − e^(−n / 20)))
 *   niveau 1 → 2 : 100 XP, niveau 10 : 807, niveau 50 : 1882, niveau 100 : 2037
 * C'était aussi la courbe du compte jusqu'aux saisons (migration 1.0.84).
 */
export const GAME_XP_CAP = 2050;
export const GAME_XP_RAMP = 20;

export function gameXpToNext(level: number): number {
    return Math.ceil(GAME_XP_CAP * (1 - Math.exp(-level / GAME_XP_RAMP)));
}

/*
 * Ajoute de l'XP et enchaîne autant de montées de niveau que nécessaire.
 * `cost` : la courbe à suivre (le compte par défaut, gameXpToNext pour un niveau de jeu).
 */
export function addXp(level: number, xp: number, gained: number, cost: (level: number) => number = accountXpToNext): { level: number; xp: number } {
    let newLevel = level;
    let newXp = xp + Math.max(0, gained);

    while (newXp >= cost(newLevel)) {
        newXp -= cost(newLevel);
        newLevel++;
    }

    return {level: newLevel, xp: newXp};
}

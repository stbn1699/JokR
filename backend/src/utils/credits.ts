/*
 * Crédits gagnés en finissant un puzzle : 3, 6 ou 9 selon la difficulté choisie.
 * La plage de cases à remplir proposée pour la taille de grille est coupée en trois :
 * premier tiers (plus facile) = 3 crédits, deuxième = 6, dernier tiers (plus difficile) = 9.
 */

// Crédits offerts à la création d'un compte (cadeau de bienvenue, annoncé par une popup à la première connexion)
export const WELCOME_CREDITS = 500;

// crédits du palier le plus facile ; les deux autres en donnent le double et le triple
export const MIN_CREDITS = 3;
const TIERS = 3;

export function creditsFor(emptyCells: number, minEmptyCells: number, maxEmptyCells: number): number {
    if (maxEmptyCells <= minEmptyCells) return MIN_CREDITS;
    const position = (emptyCells - minEmptyCells) / (maxEmptyCells - minEmptyCells);
    const tier = 1 + Math.floor(Math.min(Math.max(position, 0), 1) * TIERS);
    return MIN_CREDITS * Math.min(tier, TIERS);
}

// Crédits pour chaque nombre de cases à remplir d'une plage (affichés avant de jouer)
export function creditsTable(minEmptyCells: number, maxEmptyCells: number): Record<number, number> {
    const table: Record<number, number> = {};
    for (let empty = minEmptyCells; empty <= maxEmptyCells; empty++) {
        table[empty] = creditsFor(empty, minEmptyCells, maxEmptyCells);
    }
    return table;
}

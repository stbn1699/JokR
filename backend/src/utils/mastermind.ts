import {clampXp} from "./xpBounds.js";
import {creditsFor} from "./credits.js";
import type {Random, WordSizeLimits} from "./words.js";

/*
 * Mastermind : trouver une combinaison de 3 à 6 pions en 10 essais.
 * Jusqu'à six couleurs (0 blanc, 1 vert, 2 bleu, 3 rouge, 4 orange, 5 violet) : une partie à n couleurs utilise
 * les n premières. Une couleur peut revenir plusieurs fois.
 * La combinaison reste sur le serveur : après chaque essai, le joueur ne reçoit que deux nombres,
 * les pions de la bonne couleur bien placés, puis ceux de la bonne couleur mal placés.
 * Difficulté : taille = nombre de pions, curseur = nombre de couleurs utilisables.
 */

export const MASTERMIND_COLORS = 6;
export const MASTERMIND_ATTEMPTS = 10;

export type MastermindScore = { placed: number; misplaced: number };
export type MastermindGuess = MastermindScore & { colors: number[] };
export type MastermindPuzzle = {
    size: number; colors: number; maxAttempts: number; secret: number[]; guesses: MastermindGuess[];
    // combinaison connue d'avance (défis) : après le dernier essai, chaque essai en plus coûte du temps au lieu de faire perdre
    forgiving?: boolean;
    // niveaux : essais déjà joués au départ (ils comptent dans maxAttempts)
    given?: number[][];
};

// Défis : temps ajouté par un essai au-delà du nombre prévu
export const MASTERMIND_EXTRA_GUESS_PENALTY_MS = 30_000;

export const MASTERMIND_DEFAULT_SIZE = 4;
export const MASTERMIND_SIZES: readonly WordSizeLimits[] = [
    {size: 3, min: 3, max: 6, default: 4},
    {size: 4, min: 3, max: 6, default: 6},
    {size: 5, min: 3, max: 6, default: 6},
    {size: 6, min: 3, max: 6, default: 6},
];

export function generateMastermind(size: number, colors: number, random: Random): MastermindPuzzle {
    const secret = Array.from({length: size}, () => random(colors));
    return {size, colors, maxAttempts: MASTERMIND_ATTEMPTS, secret, guesses: []};
}

// Combinaison envoyée par le joueur : la bonne longueur, et des couleurs de la partie
export const isMastermindGuess = (size: number, colors: number, guess: unknown): guess is number[] =>
    Array.isArray(guess) && guess.length === size
    && guess.every(c => Number.isInteger(c) && c >= 0 && c < colors);

// Un pion du secret ne compte qu'une fois : d'abord comme bien placé, sinon pour un seul pion mal placé
export function scoreMastermind(secret: readonly number[], guess: readonly number[]): MastermindScore {
    let placed = 0;
    const secretLeft = new Array<number>(MASTERMIND_COLORS).fill(0);
    const guessLeft = new Array<number>(MASTERMIND_COLORS).fill(0);
    secret.forEach((color, i) => {
        if (guess[i] === color) placed++;
        else {
            secretLeft[color]!++;
            guessLeft[guess[i]!]!++;
        }
    });
    const misplaced = secretLeft.reduce((sum, count, color) => sum + Math.min(count, guessLeft[color]!), 0);
    return {placed, misplaced};
}

// Essais déjà sur le plateau au départ (niveaux), avec leur réponse
export const givenGuesses = ({secret, given = []}: Pick<MastermindPuzzle, "secret" | "given">): MastermindGuess[] =>
    given.map(colors => ({colors, ...scoreMastermind(secret, colors)}));

// Référence : baseXp pour 4 pions et 6 couleurs ; l'XP suit le nombre de combinaisons possibles (couleurs ^ pions)
export function mastermindXp(baseXp: number, size: number, colors: number): number {
    const combinations = size * Math.log(colors) / (4 * Math.log(6));
    return clampXp(baseXp * Math.pow(combinations, 1.3));
}

export const mastermindCredits = (_size: number, colors: number) => creditsFor(colors, 3, MASTERMIND_COLORS);

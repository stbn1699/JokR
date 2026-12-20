import type {WinResult} from "./gameResult.model.ts";

// Mastermind : une couleur = un numéro de 0 à 5 (voir MASTERMIND_COLORS)
export type MastermindScore = { placed: number; misplaced: number };
export type MastermindGuess = MastermindScore & { colors: number[] };
// colors : nombre de couleurs utilisables (les premières de MASTERMIND_COLORS)
export type MastermindPuzzle = { size: number; colors: number; maxAttempts: number; guesses: MastermindGuess[] };
// secret : la combinaison, donnée à la fin de la partie ; penaltyMs : défis, essai au-delà du nombre prévu
export type MastermindAnswer = MastermindScore & { state: "playing" | "won" | "lost"; secret?: number[]; result?: WinResult; penaltyMs?: number };

import {describe, expect, it} from "vitest";
import {
    generateMastermind, isMastermindGuess, MASTERMIND_ATTEMPTS, MASTERMIND_COLORS, MASTERMIND_SIZES, mastermindCredits, mastermindXp, scoreMastermind,
} from "./mastermind.js";

function seeded(seed: number) {
    let state = seed;
    return (max: number) => {
        state = (state * 48271) % 2147483647;
        return state % max;
    };
}

describe("Mastermind", () => {
    it("génère une combinaison de la bonne taille, avec les couleurs de la partie", () => {
        const random = seeded(17);
        for (const {size, min, max} of MASTERMIND_SIZES) {
            for (let colors = min; colors <= max; colors++) {
                const puzzle = generateMastermind(size, colors, random);
                expect(puzzle.secret).toHaveLength(size);
                expect(puzzle.secret.every(c => c >= 0 && c < colors)).toBe(true);
                expect(puzzle.maxAttempts).toBe(MASTERMIND_ATTEMPTS);
                expect(puzzle.guesses).toEqual([]);
            }
        }
        expect(MASTERMIND_SIZES.every(s => s.max === MASTERMIND_COLORS)).toBe(true);
    });

    it("compte les pions bien placés puis les mal placés", () => {
        expect(scoreMastermind([0, 1, 2, 3], [0, 1, 2, 3])).toEqual({placed: 4, misplaced: 0});
        expect(scoreMastermind([0, 1, 2, 3], [3, 2, 1, 0])).toEqual({placed: 0, misplaced: 4});
        expect(scoreMastermind([0, 1, 2, 3], [4, 4, 5, 5])).toEqual({placed: 0, misplaced: 0});
        expect(scoreMastermind([0, 1, 2, 3], [0, 2, 4, 5])).toEqual({placed: 1, misplaced: 1});
    });

    it("ne compte un pion du secret qu'une seule fois quand une couleur se répète", () => {
        // un seul rouge dans le secret : les trois rouges proposés n'en valent qu'un
        expect(scoreMastermind([3, 0, 1, 2], [3, 3, 3, 4])).toEqual({placed: 1, misplaced: 0});
        expect(scoreMastermind([0, 3, 1, 2], [3, 4, 3, 3])).toEqual({placed: 0, misplaced: 1});
        // deux blancs dans le secret, un seul proposé
        expect(scoreMastermind([0, 0, 1, 2], [5, 4, 0, 4])).toEqual({placed: 0, misplaced: 1});
        expect(scoreMastermind([0, 0, 1, 1], [1, 1, 0, 0])).toEqual({placed: 0, misplaced: 4});
        expect(scoreMastermind([0, 0, 1, 1], [0, 1, 0, 2])).toEqual({placed: 1, misplaced: 2});
    });

    it("refuse une combinaison de la mauvaise taille ou avec une couleur hors de la partie", () => {
        expect(isMastermindGuess(4, 6, [0, 1, 2, 5])).toBe(true);
        expect(isMastermindGuess(4, 4, [0, 1, 2, 5])).toBe(false);
        expect(isMastermindGuess(4, 6, [0, 1, 2])).toBe(false);
        expect(isMastermindGuess(4, 6, [0, 1, 2, 6])).toBe(false);
        expect(isMastermindGuess(4, 6, [0, 1, 2, 1.5])).toBe(false);
        expect(isMastermindGuess(4, 6, "0123")).toBe(false);
    });

    it("donne plus d'XP et de crédits avec plus de pions ou de couleurs", () => {
        expect(mastermindXp(50, 4, 6)).toBe(50);
        for (const {size, min, max} of MASTERMIND_SIZES) {
            expect(mastermindXp(50, size, max)).toBeGreaterThan(mastermindXp(50, size, min));
            expect(mastermindCredits(size, min)).toBe(1);
            expect(mastermindCredits(size, max)).toBe(3);
        }
        expect(mastermindXp(50, 6, 6)).toBeGreaterThan(mastermindXp(50, 5, 6));
    });
});

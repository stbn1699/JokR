import {afterEach, describe, expect, it, vi} from "vitest";
import {finalTime, MAX_GAP_MS, pauseClock, PuzzleStore, resumeClock, shownTime} from "./PuzzleStore.js";
import {packState, unpackState} from "./puzzleSaves.js";

const puzzle = Array.from({length: 9}, (_, r) => Array.from({length: 9}, (_, c) => (r === c ? r + 1 : 0)));

describe("PuzzleStore", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it("mémorise une grille et son nombre d'indices", () => {
        const store = new PuzzleStore<number[][]>();
        const id = store.create(puzzle, 9);
        const game = store.get(id);
        expect(game?.puzzle).toBe(puzzle);
        expect(game?.cluesCount).toBe(9);
    });

    it("donne un identifiant différent à chaque partie", () => {
        const store = new PuzzleStore<number[][]>();
        expect(store.create(puzzle, 9)).not.toBe(store.create(puzzle, 9));
    });

    it("oublie une partie supprimée (pas de double validation)", () => {
        const store = new PuzzleStore<number[][]>();
        const id = store.create(puzzle, 9);
        store.delete(id);
        expect(store.get(id)).toBeUndefined();
    });

    it("garde 24 h la grille d'une partie terminée (défi entre amis), sans la rendre validable", () => {
        vi.useFakeTimers();
        const store = new PuzzleStore<number[][]>();
        const id = store.create(puzzle, 9);
        store.delete(id);
        expect(store.get(id)).toBeUndefined();
        expect(store.getFinished(id)?.puzzle).toBe(puzzle);
        vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 1);
        expect(store.getFinished(id)).toBeUndefined();
    });

    it("renvoie undefined pour un identifiant inconnu", () => {
        expect(new PuzzleStore<number[][]>().get("inconnu")).toBeUndefined();
    });

    it("oublie une partie après 6 heures sans y toucher", () => {
        vi.useFakeTimers();
        const store = new PuzzleStore<number[][]>();
        const id = store.create(puzzle, 9);

        vi.advanceTimersByTime(6 * 60 * 60 * 1000 - 1);
        expect(store.get(id)).toBeDefined();

        vi.advanceTimersByTime(6 * 60 * 60 * 1000 + 1);
        expect(store.get(id)).toBeUndefined();
    });
});

describe("chrono d'une partie", () => {
    const MIN = 60_000;
    const clock = () => ({playedMs: 0, seenAt: 0, paused: false});

    it("ne compte pas le temps où le joueur est parti", () => {
        const game = clock();
        for (let t = 15_000; t <= 5 * MIN; t += 15_000) resumeClock(game, t);
        pauseClock(game, 5 * MIN);
        expect(shownTime(game, 300 * MIN)).toBe(5 * MIN);
        resumeClock(game, 300 * MIN);
        expect(finalTime(game, 300 * MIN + 10_000)).toBe(5 * MIN + 10_000);
    });

    it("limite l'absence comptée quand la page s'est fermée sans prévenir", () => {
        const game = clock();
        resumeClock(game, 120 * MIN);
        expect(game.playedMs).toBe(MAX_GAP_MS);
    });

    it("compte tout à la validation si la page ne donne plus de signaux", () => {
        const game = clock();
        pauseClock(game, 1000);
        expect(finalTime(game, 10 * MIN)).toBe(10 * MIN);
    });

    it("garde une partie en cours d'utilisation, mais pas un défi dont le jour est passé", () => {
        vi.useFakeTimers({now: new Date("2026-12-20T09:00:00Z")});
        const store = new PuzzleStore<number[][]>();
        const free = store.create(puzzle, 9);
        const daily = store.create(puzzle, 9, {daily: "2026-12-20"});
        for (let h = 0; h < 3; h++) {
            vi.advanceTimersByTime(4 * 60 * MIN);
            expect(store.get(free)).toBeDefined();
            expect(store.get(daily)).toBeDefined();
        }
        vi.advanceTimersByTime(4 * 60 * MIN);
        expect(store.get(free)).toBeDefined();
        expect(store.get(daily)).toBeUndefined();
        vi.useRealTimers();
    });
});

describe("état d'une partie enregistré en base", () => {
    it("garde les Set et les Map (Démineur)", () => {
        const state = {puzzle: {mines: new Set([1, 2]), revealed: new Map([[3, 0]]), blown: new Set()}};
        expect(unpackState(packState(state))).toEqual(state);
    });
});

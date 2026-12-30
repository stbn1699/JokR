import {describe, expect, it} from "vitest";
import {bestDaily, favouriteHour, type JokerFacts, longestStreak, possibleDays, recapInMenu, recapJoker, recapOpen, recapPromoted} from "./recap.js";

const hours = (at: Record<number, number>) => Array.from({length: 24}, (_, h) => at[h] ?? 0);
const facts = (f: Partial<JokerFacts> = {}): JokerFacts => ({
    hours: hours({}), grids: 0, topGame: 0, games: 0, playedDays: 0, possibleDays: 0, dailies: 0, dailyWins: 0, levels: 0,
    answers: 0, correct: 0, bets: 0, friendChallenges: 0, ...f,
});

describe("récap : dates", () => {
    it("s'ouvre le 1er janvier et se montre en tête des jeux jusqu'au 10 compris", () => {
        expect(recapOpen("2026-12-31")).toBe(false);
        expect(recapOpen("2027-01-01")).toBe(true);
        expect(recapPromoted("2026-12-31")).toBe(false);
        expect(recapPromoted("2027-01-01")).toBe(true);
        expect(recapPromoted("2027-01-10")).toBe(true);
        expect(recapPromoted("2027-01-11")).toBe(false);
        expect(recapInMenu("2027-01-31")).toBe(true);
        expect(recapInMenu("2027-02-01")).toBe(false);
        expect(recapOpen("2027-06-01")).toBe(true);
    });
});

describe("récap : jours", () => {
    it("trouve la plus longue série, même dans le désordre ou avec des doublons", () => {
        expect(longestStreak([]).length).toBe(0);
        expect(longestStreak(["2026-11-03", "2026-11-01", "2026-11-02", "2026-11-02", "2026-11-05"]).length).toBe(3);
        expect(longestStreak(["2026-11-30", "2026-12-01"])).toEqual({length: 2, from: "2026-11-30", to: "2026-12-01"});
    });

    it("ne casse pas la série pendant la panne, sans compter les jours manqués", () => {
        expect(longestStreak(["2026-12-20", "2026-12-21", "2026-12-26"]).length).toBe(3);
        expect(longestStreak(["2026-12-20", "2026-12-26"]).length).toBe(2);
        // le 20, jokr.in marchait encore : ce jour manqué casse la série
        expect(longestStreak(["2026-12-19", "2026-12-26"]).length).toBe(1);
    });

    it("compte les jours possibles, sans ceux de la panne où il n'a pas joué", () => {
        expect(possibleDays("2026-12-20", [])).toBe(1);
        expect(possibleDays("2026-12-20", ["2026-12-20", "2026-12-24"])).toBe(2);
        expect(possibleDays("2027-01-01", [])).toBe(0);
    });

    it("donne l'heure la plus jouée", () => {
        expect(favouriteHour(hours({}))).toBeNull();
        expect(favouriteHour(hours({9: 2, 22: 5}))).toBe(22);
        expect(favouriteHour(hours({0: 3}))).toBe(0);
    });
});

describe("récap : plus beau coup", () => {
    it("prend le défi où le plus de joueurs sont derrière", () => {
        const a = {rank: 1, total: 4, durationMs: 50}, b = {rank: 2, total: 12, durationMs: 90}, c = {rank: 2, total: 12, durationMs: 60};
        expect(bestDaily([a, b, c])).toBe(c);
    });

    it("ne se vante pas d'une première place tout seul", () => {
        expect(bestDaily([{rank: 1, total: 1, durationMs: 50}])).toBeNull();
        expect(bestDaily([])).toBeNull();
    });
});

describe("récap : Jokers", () => {
    it("donne le Joker curieux sans habitude marquée", () => {
        expect(recapJoker(facts())).toBe("curieux");
        // trop peu de grilles pour parler d'habitude
        expect(recapJoker(facts({grids: 2, topGame: 2, games: 1, hours: hours({23: 2})}))).toBe("curieux");
    });

    it("reconnaît chaque Joker", () => {
        expect(recapJoker(facts({grids: 10, hours: hours({23: 3, 1: 2, 14: 5})}))).toBe("minuit");
        expect(recapJoker(facts({grids: 10, hours: hours({6: 4, 14: 6})}))).toBe("aube");
        expect(recapJoker(facts({playedDays: 9, possibleDays: 10}))).toBe("metronome");
        expect(recapJoker(facts({dailies: 10, dailyWins: 3}))).toBe("eclair");
        expect(recapJoker(facts({grids: 20, topGame: 15, games: 3}))).toBe("fidele");
        expect(recapJoker(facts({games: 14}))).toBe("explorateur");
        expect(recapJoker(facts({levels: 100}))).toBe("grimpeur");
        expect(recapJoker(facts({answers: 200, correct: 150}))).toBe("savant");
        expect(recapJoker(facts({bets: 300}))).toBe("flambeur");
        expect(recapJoker(facts({friendChallenges: 10}))).toBe("complice");
    });

    it("prend celui que le joueur dépasse le plus", () => {
        expect(recapJoker(facts({bets: 330, levels: 250}))).toBe("grimpeur");
        expect(recapJoker(facts({bets: 900, levels: 250}))).toBe("flambeur");
    });
});

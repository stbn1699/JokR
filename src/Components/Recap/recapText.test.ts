import {describe, expect, it} from "vitest";
import type {Recap} from "../../../backend/src/utils/recap.ts";
import {dayMonth, jokerStats, oneIn, recapCalendar, thinkingTime} from "./recapText.ts";

const recap = (r: Partial<Recap> = {}): Recap => ({
    year: 2026, username: "Camille", joined: "2026-03-01", played: true, grids: {count: 0, durationMs: 0, games: [], gamesCount: 0},
    days: null, daily: null, chance: null, quizz: null, duel: null, everyone: {grids: 0}, joker: "curieux", ...r,
});

describe("récap : textes", () => {
    it("écrit les dates et les durées", () => {
        expect(dayMonth("2026-11-01")).toBe("1er novembre");
        expect(dayMonth("2026-12-13")).toBe("13 décembre");
        expect(thinkingTime(20_000)).toBe("moins d'une minute");
        expect(thinkingTime(60_000)).toBe("1 minute");
        expect(thinkingTime(52 * 60_000)).toBe("52 minutes");
        expect(thinkingTime((19 * 60 + 5) * 60_000)).toBe("19 h 05");
        expect(thinkingTime(120 * 60_000)).toBe("2 h");
    });

    it("donne la part du joueur dans les grilles de tout le monde", () => {
        expect(oneIn(214, 3000)).toBe(14);
        expect(oneIn(3000, 3000)).toBe(1);
        expect(oneIn(0, 3000)).toBeNull();
    });
});

describe("récap : calendrier", () => {
    it("montre novembre et décembre, la série en avant et la panne à part", () => {
        const months = recapCalendar(recap({days: {
            played: ["2026-11-02", "2026-12-05", "2026-12-06", "2026-12-24"], streak: {length: 2, from: "2026-12-05", to: "2026-12-06"}, hour: 22,
        }}));
        expect(months.map(m => [m.name, m.blanks, m.days.length])).toEqual([["novembre", 6, 30], ["décembre", 1, 31]]);
        const state = (date: string) => months.flatMap(m => m.days).find(d => d.date === date)?.state;
        expect(state("2026-11-02")).toBe("played");
        expect(state("2026-12-05")).toBe("streak");
        expect(state("2026-12-23")).toBe("outage");
        expect(state("2026-12-24")).toBe("played");
        expect(state("2026-11-03")).toBe("none");
    });

    it("ne raye pas les jours d'avant l'inscription", () => {
        const days = recapCalendar(recap({joined: "2026-12-28"})).flatMap(m => m.days);
        expect(days.filter(d => d.state === "outage").map(d => d.date)[0]).toBe("2026-12-28");
    });
});

describe("récap : chiffres du Joker", () => {
    it("n'en montre pas plus de quatre, et aucun quand il n'y a rien", () => {
        expect(jokerStats(recap())).toEqual([]);
        expect(jokerStats(recap({
            grids: {count: 214, durationMs: 1, gamesCount: 9, games: [{code: "QUEENS", name: "Queens", count: 71}]},
            days: {played: [], streak: {length: 14, from: "", to: ""}, hour: 22}, daily: {done: 46, podiums: 21, wins: 9, best: null},
            quizz: {answers: 412, percent: 71, topic: null},
        })).map(s => s.value)).toEqual(["214", "Queens", "14 jours", "9"]);
    });
});

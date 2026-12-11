import {describe, expect, it} from "vitest";
import {dailyShare, gameAt, levelShare, shareTime} from "./share.ts";

const ORIGIN = "https://jokr.example.com";

describe("share", () => {
    it("écrit le temps en minutes:secondes", () => {
        expect(shareTime(45_000)).toBe("0:45");
        expect(shareTime(151_000)).toBe("2:31");
        expect(shareTime(3_765_000)).toBe("1:02:45");
    });

    it("accorde le nom du jeu", () => {
        expect(gameAt("SUDOKU", "Sudoku")).toBe("au Sudoku");
        expect(gameAt("tuyaux", "Tuyaux")).toBe("aux Tuyaux");
        expect(gameAt("BOUCLE", "Boucle")).toBe("à la Boucle");
        expect(gameAt("INCONNU", "Truc")).toBe("au Truc");
    });

    it("compose le défi du jour, avec le temps et le pseudo dans le lien (sans la place : elle change jusqu'à minuit)", () => {
        expect(dailyShare({gameCode: "queens", gameName: "Queens", durationMs: 151_400}, "Alice", ORIGIN)).toEqual({
            text: "J'ai fait 2:31 au Queens du jour ! Viens jouer contre moi sur JokR :",
            url: `${ORIGIN}/defi/QUEENS?temps=151&de=Alice`,
        });
        expect(dailyShare({gameCode: "MOTSMELES", gameName: "Mots mêlés", durationMs: 60_000}, null, ORIGIN).url)
            .toBe(`${ORIGIN}/defi/MOTSMELES?temps=60`);
    });

    it("compose un niveau réussi", () => {
        expect(levelShare("TUYAUX", "Tuyaux", 120, "Bob", ORIGIN)).toEqual({
            text: "J'ai réussi le niveau 120 aux Tuyaux sur JokR ! Il y en a 1000, à toi de jouer :",
            url: `${ORIGIN}/niveaux/TUYAUX?niveau=120&de=Bob`,
        });
    });
});

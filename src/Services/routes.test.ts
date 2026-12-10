import {describe, expect, it} from "vitest";
import {gameExit, isGameRoute} from "./routes.ts";

describe("gameExit", () => {
    it("ramène d'une partie libre ou d'un défi d'ami·e à l'accueil", () => {
        expect(gameExit("/playgame/SUDOKU")).toEqual({to: "/", label: "Accueil"});
        expect(gameExit("/defi-ami/42")).toEqual({to: "/", label: "Accueil"});
    });

    it("ramène d'un défi du jour (ou d'un jour passé) aux défis", () => {
        expect(gameExit("/defi/BINERO")).toEqual({to: "/?filtre=defi", label: "Défis du jour"});
        expect(gameExit("/defi/BINERO/2026-12-01")).toEqual({to: "/?filtre=defi", label: "Défis du jour"});
    });

    it("ramène d'un niveau à la carte des niveaux du jeu", () => {
        expect(gameExit("/niveaux/QUEENS/12")).toEqual({to: "/niveaux/QUEENS", label: "Niveaux"});
    });

    it("garde le header hors des parties", () => {
        for (const path of ["/", "/defi", "/niveaux/QUEENS", "/hasard", "/hasard/blackjack", "/quizz/12/solo", "/multijoueur/ABCD", "/profile"]) {
            expect(gameExit(path)).toBeNull();
        }
    });

    it("ne cache le header que sur des pages de jeu", () => {
        for (const path of ["/playgame/SUDOKU", "/defi/BINERO", "/defi-ami/42", "/niveaux/QUEENS/12"]) {
            expect(isGameRoute(path)).toBe(true);
        }
    });
});

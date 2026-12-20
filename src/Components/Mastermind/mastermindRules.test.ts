import {describe, expect, it} from "vitest";
import {colorForKey, emptyRow, erase, isComplete, pickPeg, placeColor} from "./mastermindRules.ts";

describe("ligne en cours du Mastermind", () => {
    it("remplit les pions de gauche à droite", () => {
        let row = emptyRow(4);
        for (const color of [3, 1, 1, 5]) row = placeColor(row, color);
        expect(row.pegs).toEqual([3, 1, 1, 5]);
        expect(isComplete(row)).toBe(true);
    });

    it("après un pion choisi au milieu, passe au pion vide suivant puis revient au début", () => {
        let row = pickPeg(emptyRow(4), 2);
        row = placeColor(row, 0);
        expect(row.cursor).toBe(3);
        row = placeColor(row, 1);
        expect(row.cursor).toBe(0);
        expect(row.pegs).toEqual([null, null, 0, 1]);
    });

    it("une ligne pleine remplace le pion choisi", () => {
        let row = {pegs: [0, 1, 2, 3], cursor: 1};
        row = placeColor(pickPeg(row, 1), 5) as typeof row;
        expect(row.pegs).toEqual([0, 5, 2, 3]);
    });

    it("cliquer deux fois sur un pion le vide", () => {
        const row = pickPeg(pickPeg({pegs: [0, 1, 2], cursor: 0}, 1), 1);
        expect(row.pegs).toEqual([0, null, 2]);
        expect(isComplete(row)).toBe(false);
    });

    it("le retour arrière vide le dernier pion posé", () => {
        let row = emptyRow(3);
        row = placeColor(placeColor(row, 2), 4);
        row = erase(row);
        expect(row).toEqual({pegs: [2, null, null], cursor: 1});
        row = erase(erase(row));
        expect(row).toEqual({pegs: [null, null, null], cursor: 0});
    });

    it("lit les chiffres, y compris ceux d'un clavier AZERTY sans Maj", () => {
        expect(colorForKey("1")).toBe(0);
        expect(colorForKey("6")).toBe(5);
        expect(colorForKey("é")).toBe(1);
        expect(colorForKey("-")).toBe(5);
        expect(colorForKey("7")).toBeNull();
        expect(colorForKey("a")).toBeNull();
    });
});

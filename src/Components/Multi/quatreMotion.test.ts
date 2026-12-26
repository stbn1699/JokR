import {describe, expect, it} from "vitest";
import {quatrePlay, quatreStart, type QuatreState} from "../../../backend/src/utils/quatreEnLigne.ts";
import {fallMs, quatreMotion} from "./quatreMotion.ts";

const play = (s: QuatreState, ...moves: number[]) => moves.reduce((state, move) => quatrePlay(state, state.turn, move)!, s);

describe("mouvements du quatre en ligne", () => {
    it("fait tomber le jeton de plus en plus court quand la colonne se remplit", () => {
        const a = quatreStart(0), b = play(a, 3), c = play(b, 3);
        expect(quatreMotion(a, b)).toEqual({kind: "drop", cell: 5 * 7 + 3, rows: 6, scored: 0});
        expect(quatreMotion(b, c)).toMatchObject({kind: "drop", rows: 5});
        expect(fallMs(6)).toBeGreaterThan(fallMs(5));
    });

    it("reconnaît la colonne d'où un jeton est retiré, même si le même joueur est au-dessus", () => {
        const settings = {variant: "ejection", grid: "7x6", align: "4"} as const;
        const a = play(quatreStart(0, settings), 2, 5, 2, 5);
        expect(quatreMotion(a, play(a, 7 + 2))).toEqual({kind: "eject", col: 2, seat: 0});
    });

    it("vide la grille à la partie suivante, et ne rejoue pas les coups manqués", () => {
        const a = quatreStart(0), b = play(a, 3, 3);
        expect(quatreMotion(b, a)).toMatchObject({kind: "release"});
        expect(quatreMotion(a, b)).toBeNull();
    });
});

import {describe, expect, it} from "vitest";
import {ultimePlay, ultimePlayable, ultimeStart, type UltimeState} from "./morpionUltime.js";
import {QUATRE_COLS, quatrePlay, quatreStart, type QuatreState} from "./quatreEnLigne.js";
import {createRooms} from "../services/rooms.js";

const playAll = <S extends { turn: 0 | 1 }>(play: (s: S, seat: number, m: unknown) => S | null, s: S, moves: number[]): S => {
    for (const m of moves) {
        const next = play(s, s.turn, m);
        if (!next) throw new Error(`coup refusé : ${m}`);
        s = next;
    }
    return s;
};

describe("morpion ultime", () => {
    it("envoie l'adversaire dans la petite grille de même position", () => {
        let s: UltimeState = ultimeStart(0);
        s = ultimePlay(s, 0, 4 * 9 + 2)!;
        expect(s.forced).toBe(2);
        expect(ultimePlay(s, 1, 0)).toBeNull();
        expect(ultimePlay(s, 1, 2 * 9 + 4)).not.toBeNull();
    });

    it("gagne une petite grille et laisse le choix quand la grille visée est finie", () => {
        const cells = ultimeStart(0).cells;
        // X a déjà 0 et 1 dans la grille 3 ; la grille 2 est déjà gagnée par O
        cells[3 * 9 + 0] = 0;
        cells[3 * 9 + 1] = 0;
        const s: UltimeState = {...ultimeStart(0), cells, forced: 3, boards: [null, null, 1, null, null, null, null, null, null]};
        const t = ultimePlay(s, 0, 3 * 9 + 2)!;
        expect(t.boards[3]).toBe(0);
        // case 2 jouée : la grille 2 est finie, O joue où il veut (sauf dans les grilles finies)
        expect(t.forced).toBeNull();
        expect(ultimePlayable(t)).toEqual([0, 1, 4, 5, 6, 7, 8]);
        expect(ultimePlay(t, 1, 2 * 9 + 5)).toBeNull();
        expect(ultimePlay(t, 1, 7 * 9 + 5)).not.toBeNull();
    });

    it("trouve le gagnant sur les grandes grilles", () => {
        const s: UltimeState = {...ultimeStart(0), boards: [0, 0, null, 1, 1, null, null, null, null]};
        // X joue dans la grille 2 la troisième case d'une ligne
        const cells = [...s.cells];
        cells[2 * 9 + 0] = 0;
        cells[2 * 9 + 1] = 0;
        const won = ultimePlay({...s, cells}, 0, 2 * 9 + 2)!;
        expect(won.boards[2]).toBe(0);
        expect(won.winner).toBe(0);
        expect(won.line).toEqual([0, 1, 2]);
    });
});

describe("quatre en ligne", () => {
    it("fait tomber le jeton et refuse une colonne pleine", () => {
        let s: QuatreState = quatreStart(0);
        s = quatrePlay(s, 0, 3)!;
        expect(s.cells[5 * QUATRE_COLS + 3]).toBe(0);
        s = playAll(quatrePlay, s, [3, 3, 3, 3, 3]);
        expect(quatrePlay(s, s.turn, 3)).toBeNull();
        expect(quatrePlay(s, s.turn, 7)).toBeNull();
    });

    it("voit les alignements horizontaux, verticaux et en diagonale", () => {
        expect(playAll(quatrePlay, quatreStart(0), [0, 0, 1, 1, 2, 2, 3]).winner).toBe(0);
        expect(playAll(quatrePlay, quatreStart(1), [0, 1, 0, 1, 0, 1, 0]).winner).toBe(1);
        const diag = playAll(quatrePlay, quatreStart(0), [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
        expect(diag.winner).toBe(0);
        expect(diag.line).toHaveLength(4);
    });
});

describe("salons des nouveaux jeux", () => {
    it("joue un quatre en ligne jusqu'au résultat", () => {
        const rooms = createRooms();
        const {code, token: a} = rooms.create("quatre", {userId: null, name: "Alice"});
        const {token: b} = rooms.join(code, {userId: null, name: "Bob"}, null);
        rooms.start(code, a);
        for (const [t, col] of [[a, 0], [b, 6], [a, 0], [b, 6], [a, 0], [b, 6], [a, 0]] as const) rooms.play(code, t, col);
        const v = rooms.view(code, a);
        expect(v.phase).toBe("lobby");
        expect(v.result).toMatchObject({game: "quatre", players: [{name: "Alice", rank: 1}, {name: "Bob", rank: 2}]});
        rooms.choose(code, a, "ultime");
        expect(rooms.view(code, a).game).toBe("ultime");
    });
});

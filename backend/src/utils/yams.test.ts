import {describe, expect, it} from "vitest";
import {YAMS_CATEGORIES, yamsPlay, yamsPoints, yamsRanks, yamsStart, type YamsState, yamsTotal} from "./yams.js";
import {createRooms} from "../services/rooms.js";

// dés tirés dans l'ordre donné (valeurs 1 à 6), puis 1 à l'infini
const dice = (...values: number[]) => () => (values.shift() ?? 1) - 1;

describe("yams : points", () => {
    it("compte chaque combinaison", () => {
        expect(yamsPoints([3, 3, 3, 2, 5], "threes")).toBe(9);
        expect(yamsPoints([3, 3, 3, 2, 5], "brelan")).toBe(16);
        expect(yamsPoints([3, 3, 2, 2, 5], "brelan")).toBe(0);
        expect(yamsPoints([4, 4, 4, 4, 1], "carre")).toBe(17);
        expect(yamsPoints([2, 2, 5, 5, 5], "full")).toBe(25);
        expect(yamsPoints([5, 5, 5, 5, 5], "full")).toBe(0);
        expect(yamsPoints([1, 3, 2, 4, 6], "petite")).toBe(30);
        expect(yamsPoints([1, 3, 2, 4, 6], "grande")).toBe(0);
        expect(yamsPoints([6, 3, 2, 4, 5], "grande")).toBe(40);
        expect(yamsPoints([6, 6, 6, 6, 6], "yams")).toBe(50);
        expect(yamsPoints([6, 1, 6, 1, 6], "chance")).toBe(20);
    });

    it("ajoute le bonus à partir de 63 dans le haut de la feuille", () => {
        const sheet = Object.fromEntries(YAMS_CATEGORIES.map(c => [c, 0])) as YamsState["sheets"][number];
        Object.assign(sheet, {ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18, chance: 10});
        expect(yamsTotal(sheet)).toBe(63 + 35 + 10);
    });
});

describe("yams : tour de jeu", () => {
    it("lance, garde des dés, relance au plus 3 fois et inscrit le score", () => {
        let s = yamsStart(0, 2);
        expect(yamsPlay(s, 0, {score: "chance"}, dice())).toBeNull();
        expect(yamsPlay(s, 0, {keep: 0}, dice())).toBeNull();
        expect(yamsPlay(s, 1, {roll: true}, dice())).toBeNull();
        s = yamsPlay(s, 0, {roll: true}, dice(6, 6, 2, 3, 4))!;
        expect(s.dice).toEqual([6, 6, 2, 3, 4]);
        s = yamsPlay(s, 0, {keep: 0}, dice())!;
        s = yamsPlay(s, 0, {keep: 1}, dice())!;
        s = yamsPlay(s, 0, {roll: true}, dice(6, 1, 6))!;
        expect(s.dice).toEqual([6, 6, 6, 1, 6]);
        s = yamsPlay(s, 0, {roll: true}, dice(5, 5, 5))!;
        expect(s.rollsLeft).toBe(0);
        expect(yamsPlay(s, 0, {roll: true}, dice())).toBeNull();
        s = yamsPlay(s, 0, {score: "sixes"}, dice())!;
        expect(s.sheets[0]!.sixes).toBe(12);
        expect(s.turn).toBe(1);
        expect(s.rollsLeft).toBe(3);
        expect(s.kept).toEqual([false, false, false, false, false]);
    });

    it("finit quand toutes les feuilles sont pleines et classe les totaux", () => {
        let s = yamsStart(1, 3);
        expect(s.turn).toBe(1);
        for (let i = 0; i < 13 * 3; i++) {
            const seat = s.turn;
            // la place 2 fait toujours 6, les autres 1
            const face = seat === 2 ? 6 : 1;
            s = yamsPlay(s, seat, {roll: true}, dice(face, face, face, face, face))!;
            const free = YAMS_CATEGORIES.find(c => s.sheets[seat]![c] === null)!;
            s = yamsPlay(s, seat, {score: free}, dice())!;
        }
        expect(s.over).toBe(true);
        expect(yamsRanks(s)).toEqual([2, 2, 1]);
    });
});

describe("yams : salon", () => {
    it("lance à 3 joueurs (au moins 2, au plus 6)", () => {
        const rooms = createRooms();
        const {code, token: a} = rooms.create("yams", {userId: null, name: "Alice"});
        expect(() => rooms.start(code, a)).toThrow(/au moins 2/);
        rooms.join(code, {userId: null, name: "Bob"}, null);
        rooms.join(code, {userId: null, name: "Chloé"}, null);
        const lobby = rooms.view(code, a);
        expect(lobby).toMatchObject({capacity: 6, minPlayers: 2});
        expect(lobby.members.map(m => m.seat)).toEqual([0, 1, 2]);
        rooms.start(code, a);
        expect((rooms.view(code, a).state as YamsState).sheets).toHaveLength(3);
    });
});

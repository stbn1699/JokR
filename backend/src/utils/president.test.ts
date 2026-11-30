import {describe, expect, it} from "vitest";
import {
    cardValue, presidentCanPlay, presidentPlay, presidentRanks, presidentStart, type PresidentState, presidentTitle,
    presidentView, PRESIDENT_TWO,
} from "./president.js";
import {createRooms} from "../services/rooms.js";

// carte de valeur v (0 : le 3 … 12 : le 2) et de couleur c
const card = (v: number, c = 0) => v * 4 + c;

// Partie à la main : mains données, la place `turn` commence
const game = (hands: number[][], turn = 0): PresidentState => ({
    hands, turn, pile: [], passed: hands.map(() => false), passes: 0, finished: [], over: false, cleared: null,
});

describe("président : distribution", () => {
    it("distribue tout le jeu, trie les mains et fait ouvrir le 3 de trèfle", () => {
        let n = 0;
        const s = presidentStart(5, max => n++ % max);
        expect(s.hands.flat().sort((a, b) => a - b)).toEqual(Array.from({length: 52}, (_, i) => i));
        expect(s.hands.map(h => h.length)).toEqual([11, 11, 10, 10, 10]);
        expect(s.hands[s.turn]).toContain(0);
        for (const h of s.hands) expect([...h].sort((a, b) => a - b)).toEqual(h);
    });

    it("ne montre que sa main", () => {
        const s = game([[card(0)], [card(1), card(2)], [card(3)]]);
        const v = presidentView(s, 1);
        expect(v.hand).toEqual([card(1), card(2)]);
        expect(v.counts).toEqual([1, 2, 1]);
        expect("hands" in v).toBe(false);
        expect(presidentView(s, -1).hand).toEqual([]);
    });
});

describe("président : plis", () => {
    it("demande le même nombre de cartes, plus fortes", () => {
        const pile = [{seat: 0, cards: [card(4, 0), card(4, 1)]}];
        const hand = [card(5, 0), card(5, 2), card(6, 0), card(3, 0), card(3, 1)];
        expect(presidentCanPlay(pile, hand, [card(5, 0), card(5, 2)])).toBe(true);
        expect(presidentCanPlay(pile, hand, [card(5, 0)])).toBe(false);
        expect(presidentCanPlay(pile, hand, [card(3, 0), card(3, 1)])).toBe(false);
        expect(presidentCanPlay(pile, hand, [card(5, 0), card(6, 0)])).toBe(false);
        expect(presidentCanPlay([], hand, [card(9, 0)])).toBe(false);
    });

    it("ramasse le pli quand tous les autres passent, le dernier à jouer rouvre", () => {
        let s = game([[card(0), card(8)], [card(1), card(2)], [card(3), card(4)]]);
        expect(presidentPlay(s, 0, {pass: true})).toBeNull();
        s = presidentPlay(s, 0, {play: [card(0)]})!;
        s = presidentPlay(s, 1, {play: [card(2)]})!;
        expect(s.turn).toBe(2);
        s = presidentPlay(s, 2, {pass: true})!;
        expect(s.turn).toBe(0);
        s = presidentPlay(s, 0, {pass: true})!;
        expect(s.pile).toEqual([]);
        expect(s.cleared).toEqual({seat: 1, cards: [card(2)]});
        expect(s.turn).toBe(1);
    });

    it("un 2 ramasse tout de suite ; le premier à finir est Président, le dernier Trou du cul", () => {
        let s = game([[card(PRESIDENT_TWO), card(5)], [card(1), card(2)], [card(3), card(4)]]);
        s = presidentPlay(s, 0, {play: [card(PRESIDENT_TWO)]})!;
        expect(s.pile).toEqual([]);
        expect(s.turn).toBe(0);
        s = presidentPlay(s, 0, {play: [card(5)]})!;
        // place 0 a fini : elle ne joue plus ; les deux autres passent jusqu'à ramasser
        expect(s.finished).toEqual([0]);
        expect(s.turn).toBe(1);
        s = presidentPlay(s, 1, {pass: true})!;
        s = presidentPlay(s, 2, {pass: true})!;
        // pli de la place 0 (qui a fini) ramassé : la suivante en jeu rouvre
        expect(s.turn).toBe(1);
        s = presidentPlay(s, 1, {play: [card(1)]})!;
        s = presidentPlay(s, 2, {play: [card(3)]})!;
        // le 4 de la place 1 est plus faible : elle passe, la place 2 rouvre et vide sa main
        expect(presidentPlay(s, 1, {play: [card(2)]})).toBeNull();
        s = presidentPlay(s, 1, {pass: true})!;
        expect(s.turn).toBe(2);
        s = presidentPlay(s, 2, {play: [card(4)]})!;
        expect(s.over).toBe(true);
        expect(s.finished).toEqual([0, 2, 1]);
        expect(presidentRanks(s)).toEqual([1, 3, 2]);
        expect(presidentTitle(1, 3)).toBe("Président");
        expect(presidentTitle(3, 3)).toBe("Trou du cul");
        expect(presidentTitle(2, 5)).toBe("Vice-président");
        expect(presidentTitle(3, 5)).toBe("Neutre");
    });

    it("refuse une carte qu'on n'a pas", () => {
        const s = game([[card(0)], [card(1)], [card(2)]]);
        expect(presidentPlay(s, 0, {play: [card(1)]})).toBeNull();
        expect(presidentPlay(s, 1, {play: [card(1)]})).toBeNull();
        expect(cardValue(card(7, 3))).toBe(7);
    });
});

describe("président : salon", () => {
    it("demande 3 joueurs et cache les mains des autres", () => {
        const rooms = createRooms();
        const {code, token: a} = rooms.create("president", {userId: null, name: "Alice"});
        const {token: b} = rooms.join(code, {userId: null, name: "Bob"}, null);
        expect(() => rooms.start(code, a)).toThrow(/au moins 3/);
        rooms.join(code, {userId: null, name: "Chloé"}, null);
        rooms.start(code, a);
        const va = rooms.view(code, a).state as { hand: number[]; counts: number[] };
        const vb = rooms.view(code, b).state as { hand: number[] };
        expect(va.counts).toEqual([18, 17, 17]);
        expect(va.hand).toHaveLength(18);
        expect(va.hand.some(c => vb.hand.includes(c))).toBe(false);
        expect(JSON.stringify(rooms.view(code, a))).not.toContain('"hands"');
    });
});


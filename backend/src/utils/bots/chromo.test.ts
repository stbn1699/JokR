import {describe, expect, it} from "vitest";
import {chromoCard, chromoPlay, chromoRanks, chromoStart, type ChromoState} from "../chromo.js";
import {chromoBot} from "./chromo.js";

const num = (c: number, v: number) => c * 25 + v;
const plus2 = (c: number) => c * 25 + 19;
const CAMELEON = 100;

// hasard reproductible (mulberry32)
const seeded = (seed: number) => {
    let a = seed >>> 0;
    return (max: number) => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * max);
    };
};

const game = (hands: number[][], top: number, extra: Partial<ChromoState> = {}): ChromoState => ({
    hands, deck: [num(0, 5), num(1, 5)], discard: [top], color: chromoCard(top).color, turn: 0, dir: 1, pending: 0,
    pendingKind: null, drawn: null, stack: true, stackSame: false, handSize: 7, drawUntil: false, limit: null, out: [], dealer: 0, winner: null, voids: hands.map(() => []), events: [], ...extra,
});

describe("robot de chromo", () => {
    it("ne joue que des coups permis et finit toujours ses parties, à tous les niveaux", () => {
        for (let level = 1; level <= 5; level++) {
            for (let seed = 1; seed <= 12; seed++) {
                const random = seeded(seed * 10 + level);
                let s = chromoStart(seed, 2 + seed % 7, random);
                let moves = 0;
                while (s.winner === null && moves < 3000) {
                    const next = chromoPlay(s, s.turn, chromoBot(s, level, random), random);
                    expect(next).not.toBeNull();
                    s = next!;
                    moves++;
                }
                expect(s.winner).not.toBeNull();
                expect(chromoRanks(s)).not.toBeNull();
            }
        }
    });

    it("pioche quand rien ne se pose", () => {
        expect(chromoBot(game([[num(3, 6)], [num(1, 2)]], num(1, 5)), 3, seeded(1))).toEqual({draw: true});
    });

    it("annonce la couleur dont il a le plus de cartes", () => {
        const s = game([[CAMELEON, num(2, 1), num(2, 3), num(0, 4)], [num(1, 2)]], num(1, 5));
        expect(chromoBot(s, 2, seeded(1))).toEqual({play: CAMELEON, color: 2});
    });

    it("garde son Caméléon quand il a autre chose à poser (Moyen et plus)", () => {
        const s = game([[CAMELEON, num(1, 2), num(3, 3)], [num(1, 2), num(0, 1), num(0, 2)]], num(1, 5));
        for (let seed = 1; seed <= 20; seed++) expect(chromoBot(s, 5, seeded(seed))).toEqual({play: num(1, 2)});
    });

    it("attaque le joueur suivant qui n'a plus qu'une carte (Difficile et plus)", () => {
        const s = game([[num(1, 9), plus2(1), num(3, 3)], [num(0, 1)], [num(0, 2), num(0, 3), num(0, 4)]], num(1, 5));
        for (let seed = 1; seed <= 20; seed++) expect(chromoBot(s, 5, seeded(seed))).toEqual({play: plus2(1)});
    });
});

import {describe, expect, it} from "vitest";
import {
    CHROMO_CARDS, CHROMO_FX, chromoCanPlay, chromoCard, chromoCardPoints, chromoFace, chromoPause, chromoPlay, chromoPlayable, chromoRanks, chromoStart,
    type ChromoState, chromoView,
} from "./chromo.js";

// Cartes : couleur c (0 violet, 1 orange, 2 turquoise, 3 rose)
const num = (c: number, v: number, second = false) => c * 25 + (v === 0 ? 0 : v + (second ? 9 : 0));
const plus2 = (c: number) => c * 25 + 19;
const demitour = (c: number) => c * 25 + 21;
const saute = (c: number) => c * 25 + 23;
const CAMELEON = 100, CAMELEON4 = 104;

// hasard prévisible
const zero = () => 0;
const counter = () => {
    let i = 0;
    return (max: number) => i++ % max;
};

// hasard reproductible pour les parties entières (mulberry32 : un simple LCG répète ses bits faibles)
const seeded = (seed: number) => {
    let a = seed >>> 0;
    return (max: number) => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * max);
    };
};

// Partie à la main : mains données, carte du dessus `top`, pioche `deck`, la place `turn` joue
const game = (hands: number[][], top: number, extra: Partial<ChromoState> = {}): ChromoState => ({
    hands, deck: [num(0, 5), num(1, 5), num(2, 5), num(3, 5)], discard: [top], color: chromoCard(top).color, turn: 0, dir: 1,
    pending: 0, pendingKind: null, drawn: null, stack: true, stackSame: false, handSize: 7, drawUntil: false, limit: null, out: [], dealer: hands.length - 1, winner: null,
    voids: hands.map(() => []), events: [], ...extra,
});

describe("chromo : cartes", () => {
    it("compte 108 cartes : 19 chiffres, 6 actions par couleur, 4 Caméléon et 4 Caméléon +4", () => {
        const cards = Array.from({length: CHROMO_CARDS}, (_, i) => chromoCard(i));
        for (let c = 0; c < 4; c++) {
            const mine = cards.filter(card => card.color === c);
            expect(mine).toHaveLength(25);
            expect(mine.filter(card => card.kind === 0)).toHaveLength(1);
            for (let v = 1; v <= 9; v++) expect(mine.filter(card => card.kind === v)).toHaveLength(2);
            for (const kind of ["plus2", "demitour", "saute"]) expect(mine.filter(card => card.kind === kind)).toHaveLength(2);
        }
        expect(cards.filter(card => card.kind === "cameleon")).toHaveLength(4);
        expect(cards.filter(card => card.kind === "cameleon4")).toHaveLength(4);
    });

    it("nomme les fichiers des cartes et compte leurs points", () => {
        expect(chromoFace(num(0, 7))).toBe("violet-7");
        expect(chromoFace(plus2(3))).toBe("rose-plus2");
        expect(chromoFace(CAMELEON4)).toBe("cameleon4");
        expect(chromoCardPoints(num(2, 7))).toBe(7);
        expect(chromoCardPoints(saute(1))).toBe(20);
        expect(chromoCardPoints(CAMELEON)).toBe(50);
    });
});

describe("chromo : départ", () => {
    it("distribue 7 cartes chacun, sans perdre ni doubler de carte", () => {
        const s = chromoStart(0, 4, counter());
        expect(s.hands.map(h => h.length)).toEqual([7, 7, 7, 7]);
        const all = [...s.hands.flat(), ...s.deck, ...s.discard].sort((a, b) => a - b);
        expect(all).toEqual(Array.from({length: CHROMO_CARDS}, (_, i) => i));
        expect(chromoCard(s.discard[0]!).kind).not.toBe("cameleon4");
    });

    it("tourne le donneur à chaque manche", () => {
        expect(chromoStart(0, 3, counter()).dealer).toBe(0);
        expect(chromoStart(4, 3, counter()).dealer).toBe(1);
    });

    it("ne retourne jamais un Caméléon +4", () => {
        for (let seed = 0; seed < 200; seed++) {
            let i = seed;
            const s = chromoStart(seed, 2 + seed % 7, max => (i = (i * 7 + 3) % 1009) % max);
            expect(chromoCard(s.discard[0]!).kind).not.toBe("cameleon4");
        }
    });
});

describe("chromo : poser une carte", () => {
    it("suit la couleur ou le symbole, ou pose un Caméléon", () => {
        const s = game([[], []], num(1, 5));
        expect(chromoCanPlay(s, num(1, 2))).toBe(true);
        expect(chromoCanPlay(s, num(3, 5))).toBe(true);
        expect(chromoCanPlay(s, num(3, 6))).toBe(false);
        expect(chromoCanPlay(s, CAMELEON)).toBe(true);
        expect(chromoCanPlay(s, CAMELEON4)).toBe(true);
        const actions = game([[], []], saute(0));
        expect(chromoCanPlay(actions, saute(2))).toBe(true);
        expect(chromoCanPlay(actions, plus2(2))).toBe(false);
    });

    it("refuse un coup hors de son tour, une carte qu'on n'a pas, une carte qui ne se pose pas", () => {
        const s = game([[num(1, 2), num(3, 6)], [num(1, 3)]], num(1, 5));
        expect(chromoPlay(s, 1, {play: num(1, 3)}, zero)).toBeNull();
        expect(chromoPlay(s, 0, {play: num(1, 3)}, zero)).toBeNull();
        expect(chromoPlay(s, 0, {play: num(3, 6)}, zero)).toBeNull();
        expect(chromoPlay(s, 0, "n'importe quoi", zero)).toBeNull();
        const next = chromoPlay(s, 0, {play: num(1, 2)}, zero)!;
        expect(next.hands[0]).toEqual([num(3, 6)]);
        expect(next.discard.at(-1)).toBe(num(1, 2));
        expect(next.turn).toBe(1);
    });

    it("demande une couleur pour un Caméléon, et la garde", () => {
        const s = game([[CAMELEON, num(0, 1)], [num(1, 3)]], num(1, 5));
        expect(chromoPlay(s, 0, {play: CAMELEON}, zero)).toBeNull();
        expect(chromoPlay(s, 0, {play: CAMELEON, color: 4}, zero)).toBeNull();
        const next = chromoPlay(s, 0, {play: CAMELEON, color: 2}, zero)!;
        expect(next.color).toBe(2);
        expect(chromoCanPlay(next, num(2, 9))).toBe(true);
        expect(chromoCanPlay(next, num(1, 3))).toBe(false);
    });

    it("Saute fait passer le suivant, Demi-tour change le sens", () => {
        const hands = [[saute(0), num(0, 1)], [num(0, 2)], [num(0, 3)], [demitour(0), num(0, 4)]];
        expect(chromoPlay(game(hands, num(0, 9)), 0, {play: saute(0)}, zero)!.turn).toBe(2);
        const reversed = chromoPlay(game(hands, num(0, 9), {turn: 3}), 3, {play: demitour(0)}, zero)!;
        expect(reversed.dir).toBe(-1);
        expect(reversed.turn).toBe(2);
    });

    it("à 2 joueurs, Demi-tour et Saute font rejouer", () => {
        const hands = [[demitour(0), saute(0), num(0, 1)], [num(0, 2)]];
        expect(chromoPlay(game(hands, num(0, 9)), 0, {play: demitour(0)}, zero)!.turn).toBe(0);
        expect(chromoPlay(game(hands, num(0, 9)), 0, {play: saute(0)}, zero)!.turn).toBe(0);
    });
});

describe("chromo : piocher", () => {
    it("pioche une carte qui ne se pose pas : le tour passe", () => {
        const s = game([[num(3, 6)], [num(1, 3)]], num(1, 5), {deck: [num(2, 8)]});
        const next = chromoPlay(s, 0, {draw: true}, zero)!;
        expect(next.hands[0]).toEqual([num(3, 6), num(2, 8)]);
        expect(next.turn).toBe(1);
        expect(next.drawn).toBeNull();
        expect(next.voids[0]).toEqual([1]);
    });

    it("pioche une carte qui se pose : il la pose ou la garde, et rien d'autre", () => {
        const s = game([[num(3, 6), num(1, 1)], [num(1, 3)]], num(1, 5), {deck: [num(1, 8)]});
        const drawn = chromoPlay(s, 0, {draw: true}, zero)!;
        expect(drawn.turn).toBe(0);
        expect(drawn.drawn).toBe(num(1, 8));
        expect(chromoPlayable(drawn)).toEqual([num(1, 8)]);
        expect(chromoPlay(drawn, 0, {play: num(1, 1)}, zero)).toBeNull();
        expect(chromoPlay(drawn, 0, {draw: true}, zero)).toBeNull();
        expect(chromoPlay(drawn, 0, {play: num(1, 8)}, zero)!.turn).toBe(1);
        const kept = chromoPlay(drawn, 0, {keep: true}, zero)!;
        expect(kept.turn).toBe(1);
        expect(kept.hands[0]).toContain(num(1, 8));
    });

    it("refait la pioche avec la défausse, sauf la carte du dessus", () => {
        const s = game([[num(3, 6)], [num(1, 3)]], num(1, 5), {deck: [], discard: [num(0, 1), num(0, 2), num(1, 5)]});
        const next = chromoPlay(s, 0, {draw: true}, zero)!;
        expect(next.discard).toEqual([num(1, 5)]);
        expect(next.hands[0]).toHaveLength(2);
        expect(next.deck).toHaveLength(1);
        expect(next.events.some(e => e.type === "reshuffle")).toBe(true);
    });

    it("sans pioche ni défausse, il ne pioche rien et le tour passe", () => {
        const s = game([[num(3, 6)], [num(1, 3)]], num(1, 5), {deck: []});
        const next = chromoPlay(s, 0, {draw: true}, zero)!;
        expect(next.hands[0]).toEqual([num(3, 6)]);
        expect(next.turn).toBe(1);
    });
});

describe("chromo : cumul des +2 et +4", () => {
    const hands = [[plus2(0), num(0, 1)], [plus2(1), CAMELEON4, num(2, 2)], [num(3, 3), num(3, 4)]];

    it("additionne les +2 et les +4 jusqu'à celui qui pioche", () => {
        let s = chromoPlay(game(hands, num(0, 9)), 0, {play: plus2(0)}, zero)!;
        expect([s.pending, s.pendingKind, s.turn]).toEqual([2, "plus2", 1]);
        // sous un +2 : pas un chiffre, mais un +2 ou un +4
        expect(chromoPlay(s, 1, {play: num(2, 2)}, zero)).toBeNull();
        s = chromoPlay(s, 1, {play: CAMELEON4, color: 3}, zero)!;
        expect([s.pending, s.pendingKind, s.turn, s.color]).toEqual([6, "cameleon4", 2, 3]);
        // la place 2 ne peut que piocher la note
        expect(chromoPlayable(s)).toEqual([]);
        s = chromoPlay(s, 2, {draw: true}, counter())!;
        expect(s.hands[2]).toHaveLength(2 + 6);
        expect([s.pending, s.turn]).toEqual([0, 0]);
    });

    it("sous un +4, seul un +4 se renvoie", () => {
        const s = game([[plus2(3), CAMELEON4], []], CAMELEON4, {color: 3, pending: 4, pendingKind: "cameleon4"});
        expect(chromoCanPlay(s, plus2(3))).toBe(false);
        expect(chromoCanPlay(s, CAMELEON4)).toBe(true);
    });

    it("sans cumul, le joueur visé pioche tout de suite et passe son tour", () => {
        const s = chromoPlay(game(hands, num(0, 9), {stack: false}), 0, {play: plus2(0)}, zero)!;
        expect(s.hands[1]).toHaveLength(3 + 2);
        expect([s.pending, s.turn]).toEqual([0, 2]);
    });
});

describe("chromo : fin de partie", () => {
    it("le premier sans carte gagne, les autres sont classés par leurs points", () => {
        const s = game([[num(0, 1)], [num(1, 9), saute(1)], [num(2, 3)], [CAMELEON]], num(0, 5));
        const next = chromoPlay(s, 0, {play: num(0, 1)}, zero)!;
        expect(next.winner).toBe(0);
        expect(chromoPlay(next, 1, {draw: true}, zero)).toBeNull();
        expect(chromoRanks(next)).toEqual([1, 3, 2, 4]);
    });

    it("finir sur un +2 fait quand même piocher le suivant", () => {
        const s = game([[plus2(0)], [num(1, 1)]], num(0, 5));
        const next = chromoPlay(s, 0, {play: plus2(0)}, zero)!;
        expect(next.winner).toBe(0);
        expect(next.hands[1]).toHaveLength(3);
    });

    it("des points égaux donnent des ex æquo", () => {
        const s = game([[], [num(1, 4)], [num(2, 4)]], num(0, 5), {winner: 0});
        expect(chromoRanks(s)).toEqual([1, 2, 2]);
        expect(chromoRanks(game([[num(0, 1)], [num(0, 2)]], num(0, 5)))).toBeNull();
    });
});

describe("chromo : ce que chacun voit", () => {
    it("ne montre que sa main, et la carte piochée seulement à celui qui l'a piochée", () => {
        const s = game([[num(0, 1), num(0, 2)], [num(1, 3)], [num(2, 4)]], num(0, 5), {drawn: num(0, 2)});
        const mine = chromoView(s, 0);
        expect(mine.hand).toEqual([num(0, 1), num(0, 2)]);
        expect(mine.counts).toEqual([2, 1, 1]);
        expect(mine.drawn).toBe(num(0, 2));
        expect(mine.deckCount).toBe(4);
        expect(mine.top).toBe(num(0, 5));
        expect(mine.under).toBeNull();
        expect(chromoView(game([[], []], num(0, 5), {discard: [num(1, 1), num(0, 5)]}), 0).under).toBe(num(1, 1));
        const other = chromoView(s, 1);
        expect(other.drawn).toBeNull();
        expect(other.hasDrawn).toBe(true);
        const watcher = chromoView(s, -1);
        expect(watcher.hand).toEqual([]);
        // rien de caché ne part : ni les mains, ni la pioche, ni la défausse
        const json = JSON.stringify(watcher);
        for (const key of ["hands", "deck", "discard"]) expect(json).not.toContain(`"${key}"`);
        expect(watcher.revealed).toBeNull();
    });

    it("montre toutes les mains une fois la partie finie", () => {
        const s = game([[], [num(1, 3)], [num(2, 4)]], num(0, 5), {winner: 0});
        expect(chromoView(s, -1).revealed).toEqual([[], [num(1, 3)], [num(2, 4)]]);
    });
});

describe("chromo : parties entières", () => {
    it("des parties au hasard se terminent toujours, sans perdre de carte", () => {
        for (let seed = 1; seed <= 60; seed++) {
            const random = seeded(seed);
            const players = 2 + seed % 7;
            let s = chromoStart(seed, players, random);
            let moves = 0;
            while (s.winner === null && moves < 5000) {
                const playable = chromoPlayable(s);
                const card = playable.length > 0 && random(4) > 0 ? playable[random(playable.length)] : undefined;
                const move = card !== undefined ? {play: card, color: random(4)} : s.drawn !== null ? {keep: true} : {draw: true};
                const next = chromoPlay(s, s.turn, move, random);
                expect(next).not.toBeNull();
                s = next!;
                moves++;
                const total = s.hands.flat().length + s.deck.length + s.discard.length;
                expect(total).toBe(CHROMO_CARDS);
            }
            expect(s.winner).not.toBeNull();
            expect(chromoRanks(s)![s.winner!]).toBe(1);
        }
    });
});

describe("chromoPause", () => {
    it("laisse le temps de la donne au début, puis du vol des cartes", () => {
        const s = chromoStart(0, 4, max => max - 1);
        const deal = chromoPause({...s, events: s.events.filter(e => e.type === "start")});
        expect(deal).toBeGreaterThan(4000);
        expect(deal).toBeLessThan(6500);
        expect(chromoPause({...s, events: [{n: 9, seat: 1, type: "play", card: 3, color: null}]})).toBe(CHROMO_FX.play + 200);
        expect(chromoPause({...s, events: [{n: 9, seat: 1, type: "draw", count: 4, pending: true}]})).toBe(CHROMO_FX.draw + 3 * CHROMO_FX.drawGap + 200);
    });
});

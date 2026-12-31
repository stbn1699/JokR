import {describe, expect, it} from "vitest";
import {type Card, newShoe, type Rank, type Suit} from "./blackjack.js";
import {bestHand, handValue} from "./pokerHands.js";
import {pokerBot} from "./bots/poker.js";
import {
    pokerDaysLeft,
    pokerClock, pokerClose, pokerOptions, pokerPlay, pokerPot, pokerRanks, pokerRefunds, pokerStart, type PokerTableState, pokerTick, pokerView,
} from "./pokerTable.js";

const SUIT: Record<string, Suit> = {c: "coeur", k: "carreau", p: "pique", t: "trefle"};
const hand = (text: string): Card[] => text.split(" ").map(c => ({rank: c.slice(0, -1) as Rank, suit: SUIT[c.at(-1)!]!}));

// hasard rejouable
function seeded(seed: number) {
    let x = seed;
    return (max: number) => {
        x = (x * 1103515245 + 12345) % 2147483648;
        return Math.floor(x / 2147483648 * max);
    };
}

const table = (variant: "ferme" | "holdem", players: number, seed = 1) => pokerStart(0, players, seeded(seed), {variant, stakes: "jetons", cave: "200"});
const chips = (s: PokerTableState) => s.players.reduce((sum, p) => sum + p.stack, 0) + (["showdown", "wait"].includes(s.street) ? 0 : pokerPot(s));
const play = (s: PokerTableState, move: unknown, seat = s.turn) => {
    const next = pokerPlay(s, seat, move, seeded(7));
    expect(next, JSON.stringify(move)).not.toBeNull();
    return next!;
};

describe("mains de poker", () => {
    it("classe et nomme les combinaisons", () => {
        const order = [
            ["Kc 9p 7t 4k 2c", "Carte haute : roi"], ["2c 2p 7t 4k 9c", "Paire de 2"], ["Ac Ap 7t 4k 9c", "Paire d'as"],
            ["Kc Kp 4t 4k 9c", "Double paire : rois et 4"], ["7c 7p 7t 4k 9c", "Brelan de 7"], ["Ac 2p 3t 4k 5c", "Quinte au 5"],
            ["10c Jp Qt Kk Ac", "Quinte à l'as"], ["2c 5c 9c Jc Qc", "Couleur à la dame"], ["Ac Ap At 8k 8c", "Full : as et 8"],
            ["Jc Jp Jt Jk 2c", "Carré de valets"], ["5p 6p 7p 8p 9p", "Quinte flush au 9"], ["10p Jp Qp Kp Ap", "Quinte flush royale"],
        ] as const;
        const hands = order.map(([cards]) => bestHand(hand(cards)));
        expect(hands.map(h => h.name)).toEqual(order.map(([, name]) => name));
        hands.slice(1).forEach((h, i) => expect(h.value).toBeGreaterThan(hands[i]!.value));
    });

    it("départage par les cartes restantes, prend les 5 meilleures sur 7, et ignore les couleurs", () => {
        expect(bestHand(hand("Ac Ap Kt 4k 9c")).value).toBeGreaterThan(bestHand(hand("At Ak Qt 4p 9p")).value);
        expect(bestHand(hand("Ac Ap Kt 4k 9c")).value).toBe(bestHand(hand("At Ak Kc 4p 9p")).value);
        expect(bestHand(hand("2c 9p 3c Jc Jp 7c Kc")).name).toBe("Couleur au roi");
        expect(bestHand(hand("Ac 2p 3t 4k 5c 6c Kc")).name).toBe("Quinte au 6");
    });
});

describe("valeur rapide", () => {
    it("donne la même valeur que la meilleure des 5 cartes, sur 5 à 7 cartes", () => {
        const random = seeded(5);
        for (let i = 0; i < 6000; i++) {
            // peu de valeurs une fois sur deux : plus de fulls, de carrés et de couleurs
            const deck = newShoe(random, 1).filter(c => i % 2 === 0 || ["A", "2", "3", "4", "5", "6"].includes(c.rank));
            const cards = deck.slice(0, 5 + i % 3);
            expect(handValue(cards)).toBe(bestHand(cards).value);
        }
    });
});

describe("table de poker", () => {
    it("poker fermé : ante, mises, cartes changées, dernier tour, on montre", () => {
        let s = table("ferme", 3);
        expect([s.street, pokerPot(s), s.current, s.turn]).toEqual(["open", 6, 0, 1]);
        s = play(s, {type: "raise", to: 10});
        s = play(s, {type: "call"});
        s = play(s, {type: "fold"});
        expect([s.street, s.turn, pokerPot(s)]).toEqual(["draw", 1, 26]);
        expect(pokerPlay(s, 1, {type: "draw", discard: [0, 1, 2, 3]}, seeded(1))).toBeNull();
        expect(pokerPlay(s, 1, {type: "draw", discard: [0, 0]}, seeded(1))).toBeNull();
        const kept = s.players[1]!.cards.slice(2);
        s = play(s, {type: "draw", discard: [0, 1]});
        expect(s.players[1]!.cards.slice(2)).toEqual(kept);
        s = play(s, {type: "draw", discard: []});
        s = play(play(s, {type: "check"}), {type: "check"});
        expect(s.street).toBe("showdown");
        expect(s.showdown!.hands.map(h => h !== null)).toEqual([false, true, true]);
        expect(chips(s)).toBe(600);
    });

    it("Hold'em : blinds, à deux le donneur parle en premier, la grande blind peut relancer", () => {
        let s = table("holdem", 2);
        expect([s.dealer, s.turn, s.current, s.players[0]!.bet, s.players[1]!.bet]).toEqual([0, 0, 4, 2, 4]);
        s = play(s, {type: "call"});
        expect([s.street, s.turn, pokerOptions(s, 1).canRaise]).toEqual(["preflop", 1, true]);
        s = play(s, {type: "check"});
        expect([s.street, s.board.length, s.turn]).toEqual(["flop", 3, 1]);
        s = play(s, {type: "raise", to: 4});
        s = play(s, {type: "fold"});
        // la mise pas suivie est rendue : il ne gagne que la blind de l'autre
        expect(s.showdown).toMatchObject({folded: true, hands: [null, null]});
        expect(s.players.map(p => p.stack)).toEqual([196, 204]);
    });

    it("refuse les coups hors tour, les relances trop petites ou au-delà des jetons", () => {
        const s = table("holdem", 3);
        const refused = (move: unknown, seat = s.turn) => expect(pokerPlay(s, seat, move, seeded(1))).toBeNull();
        refused({type: "call"}, 1);
        refused({type: "check"});
        refused({type: "raise", to: 7});
        refused({type: "raise", to: 201});
        refused({type: "raise", to: 10.5});
        refused({type: "raise", to: -5});
        refused({type: "draw", discard: []});
        refused("fold");
    });

    it("sépare les pots quand les tapis sont inégaux", () => {
        const s = table("ferme", 3);
        s.players[0]!.stack = 18;
        s.players[1]!.stack = 58;
        s.players[2]!.stack = 198;
        s.players[0]!.cards = hand("Ac Ap At Ak 2c");
        s.players[1]!.cards = hand("Kc Kp Kt 4k 2p");
        s.players[2]!.cards = hand("3c 5p 7t 9k Jc");
        let t = play(s, {type: "raise", to: 58});
        t = play(t, {type: "raise", to: 198});
        t = play(t, {type: "call"});
        // plus personne ne peut miser : il ne reste qu'à changer ses cartes
        expect(t.street).toBe("draw");
        while (t.street === "draw") t = play(t, {type: "draw", discard: []});
        // pot commun 3 × 20 à l'as, pot de côté 2 × 40 au roi, le reste rendu
        expect(t.players.map(p => p.stack)).toEqual([60, 80, 140]);
    });

    it("un petit tapis ne rouvre pas les relances à ceux qui ont déjà parlé", () => {
        const s = table("holdem", 3);
        // donneur 0, blinds 1 et 2, 0 parle
        s.players[1]!.stack = 13;
        let t = play(s, {type: "raise", to: 12});
        t = play(t, {type: "raise", to: 15});
        t = play(t, {type: "call"});
        expect(t.turn).toBe(0);
        expect(pokerOptions(t, 0)).toMatchObject({toCall: 3, canRaise: false});
        expect(pokerPlay(t, 0, {type: "raise", to: 60}, seeded(1))).toBeNull();
    });

    it("partage le pot à égalité, le jeton en trop au premier après le donneur", () => {
        const s = table("ferme", 3);
        s.players[0]!.cards = hand("Ac Ap 3t 4k 5c");
        s.players[1]!.cards = hand("At Ak 3c 4p 5p");
        s.players[2]!.cards = hand("2t 8k 9c 4c Jp");
        // couché après avoir mis 3 : le pot de 7 ne se partage pas en deux
        Object.assign(s.players[2]!, {total: 3, folded: true});
        let t = s;
        while (t.street !== "showdown") t = play(t, t.street === "draw" ? {type: "draw", discard: []} : {type: "check"});
        expect(t.showdown!.wins).toEqual([3, 4, 0]);
    });

    it("un absent est couché, n'est plus servi, puis revient ; seul, l'autre attend", () => {
        let s = table("holdem", 2);
        s = pokerTick(s, seeded(1));
        expect(s.players[0]).toMatchObject({away: true, folded: true, stack: 198});
        s = pokerTick(s, seeded(1));
        expect([s.street, s.turn, pokerClock(s)]).toEqual(["wait", -1, null]);
        s = play(s, {type: "back"}, 0);
        expect([s.street, s.hand]).toEqual(["preflop", 2]);
        expect(chips(s)).toBe(400);
    });

    it("partir couche la main et emporte le reste ; la mise reste dans le pot", () => {
        let s = table("holdem", 3);
        s = play(s, {type: "raise", to: 20});
        s = play(s, {type: "leave"}, 0);
        expect(s.players[0]).toMatchObject({left: true, folded: true, stack: 180});
        expect(s.turn).toBe(1);
        s = play(s, {type: "leave"}, 1);
        expect(s.showdown!.folded).toBe(true);
        expect(s.players[2]!.stack).toBe(222);
        s = pokerTick(s, seeded(1));
        expect(pokerRanks(s)).toEqual([3, 2, 1]);
        expect(pokerPlay(s, 2, {type: "leave"}, seeded(1))).toBeNull();
    });

    it("arrêter la table laisse finir la main ; arrêt net : chacun reprend ses mises", () => {
        let s = play(table("holdem", 2), {type: "raise", to: 50});
        expect(pokerRefunds(s)).toEqual([200, 200]);
        s = pokerClose(s);
        expect(s.over).toBe(false);
        s = pokerTick(play(s, {type: "fold"}), seeded(1));
        expect(s.over).toBe(true);
        expect(s.players.map(p => p.stack)).toEqual([204, 196]);
    });

    it("ne montre à chacun que ses cartes, et jamais le paquet", () => {
        const s = table("holdem", 3);
        const view = pokerView(s, 1);
        expect(view.deck).toBeUndefined();
        expect(view.players.map(p => p.cards.every(c => c !== null))).toEqual([false, true, false]);
        expect(pokerView(s, -1).players.flatMap(p => p.cards).every(c => c === null)).toBe(true);
    });

    // robots de tous niveaux, avec des absences et des départs : aucun coup refusé, aucun jeton créé ni perdu
    it.each(["ferme", "holdem"] as const)("%s : des tables entières sans créer ni perdre un jeton", variant => {
        let ended = 0;
        for (let seed = 1; seed <= 12; seed++) {
            const random = seeded(seed * 97);
            const players = 2 + seed % 5;
            let s = pokerStart(seed, players, random, {variant, stakes: "jetons", cave: "100"});
            for (let i = 0; i < 1500 && !s.over; i++) {
                if (s.turn < 0) {
                    const away = s.players.findIndex(p => p.away && !p.left);
                    s = s.street === "wait" && away >= 0 ? pokerPlay(s, away, {type: "back"}, random)! : pokerTick(s, random);
                } else if (random(60) === 0) s = pokerTick(s, random);
                else {
                    const next = pokerPlay(s, s.turn, pokerBot(s, 1 + (s.turn + seed) % 5, random), random);
                    expect(next).not.toBeNull();
                    s = next!;
                }
                expect(chips(s)).toBe(players * 100);
                expect(s.players.every(p => p.stack >= 0 && Number.isInteger(p.stack))).toBe(true);
            }
            if (s.over) ended++;
        }
        expect(ended).toBeGreaterThan(6);
    }, 60_000);
});

describe("âge du compte pour miser des crédits", () => {
    const now = Date.parse("2027-01-08T12:00:00Z");
    it("7 jours pleins, et le reste arrondi au jour suivant", () => {
        expect(pokerDaysLeft(new Date(now), now)).toBe(7);
        expect(pokerDaysLeft(new Date("2027-01-02T00:00:00Z"), now)).toBe(1);
        expect(pokerDaysLeft(new Date("2027-01-01T12:00:01Z"), now)).toBe(1);
        expect(pokerDaysLeft(new Date("2027-01-01T12:00:00Z"), now)).toBe(0);
        expect(pokerDaysLeft(new Date("2025-01-01T00:00:00Z"), now)).toBe(0);
    });
});

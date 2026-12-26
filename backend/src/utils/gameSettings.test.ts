import {describe, expect, it} from "vitest";
import {
    activePreset, applyPreset, changedSettings, cleanSettings, defaultSettings, GAME_SETTINGS, settingPresets, type SettingsGame,
} from "./gameSettings.js";
import {morpionFading, morpionPlay, morpionStart, type MorpionState} from "./morpion.js";
import {ultimePlay, ultimeStart, type UltimeState} from "./morpionUltime.js";
import {quatreMoves, quatrePlay, quatreStart, type QuatreState} from "./quatreEnLigne.js";
import {yamsOpen, yamsPlay, yamsRules, yamsSeatTotal, yamsStart, type YamsState} from "./yams.js";
import {CHROMO_LIMIT, chromoOver, chromoPlay, chromoRanks, chromoStart, type ChromoState} from "./chromo.js";
import {morpionBot, quatreBot, ultimeBot} from "./bots/duels.js";
import {yamsBot} from "./bots/yams.js";
import {chromoBot} from "./bots/chromo.js";
import {createRooms, type Schedule} from "../services/rooms.js";

// Hasard reproductible (mulberry32)
function seeded(seed: number) {
    let a = seed;
    return (max: number) => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * max);
    };
}

const playAll = <S extends { turn: number }>(play: (s: S, seat: number, m: unknown) => S | null, s: S, moves: unknown[]): S => moves.reduce<S>((state, m) => {
    const next = play(state, state.turn, m);
    if (!next) throw new Error(`coup refusé : ${JSON.stringify(m)}`);
    return next;
}, s);

describe("réglages", () => {
    it("donne les règles classiques par défaut, et rien à signaler", () => {
        for (const game of Object.keys(GAME_SETTINGS) as SettingsGame[]) {
            expect(cleanSettings(game, null)).toEqual(defaultSettings(game));
            expect(changedSettings(game, defaultSettings(game))).toEqual([]);
        }
        expect(defaultSettings("yams").rolls).toBe("3");
    });

    it("remplace les valeurs inconnues et celles des réglages cachés", () => {
        expect(cleanSettings("morpion", {variant: "envers", grid: "12", autre: "x"})).toEqual({...defaultSettings("morpion"), variant: "envers"});
        expect(cleanSettings("billard", {variant: "neuf", eight: "bande2", foul: "deux"})).toMatchObject({variant: "neuf", eight: "libre", foul: "deux"});
        expect(cleanSettings("chromo", {target: "500"}).target).toBe("300");
        expect(cleanSettings("chromo", {variant: ["points"]}).variant).toBe("classique");
        expect(changedSettings("chromo", cleanSettings("chromo", {variant: "points", target: "500"})).map(c => c.value)).toEqual(["Course aux points", "500"]);
    });
});

describe("préréglages", () => {
    it("n'ont que des valeurs permises, chacun est reconnu, et aucun n'est les règles classiques", () => {
        for (const game of Object.keys(GAME_SETTINGS) as SettingsGame[]) {
            expect(activePreset(game, defaultSettings(game))).toBeNull();
            for (const preset of settingPresets(game)) {
                const settings = applyPreset(game, preset, defaultSettings(game));
                expect(settings).toMatchObject(preset.settings);
                expect(activePreset(game, settings)).toBe(preset);
            }
        }
    });

    it("remplacent les autres réglages, mais gardent le match et qui commence", () => {
        const bar = settingPresets("billard").find(p => p.key === "bar")!;
        const settings = applyPreset("billard", bar, cleanSettings("billard", {variant: "neuf", aim: "aucune", match: "3", first: "perdant"}));
        expect(settings).toEqual({...defaultSettings("billard"), eight: "bande1", foul: "deux", match: "3", first: "perdant"});
        expect(activePreset("billard", settings)).toBe(bar);
        expect(activePreset("billard", {...settings, spin: "non"})).toBeNull();
    });
});

describe("morpion : variantes", () => {
    it("éphémère : le quatrième signe efface le plus ancien", () => {
        const s = playAll<MorpionState>(morpionPlay, morpionStart(0, {variant: "ephemere", grid: "3"}), [0, 1, 4, 8, 5, 3]);
        expect(morpionFading(s)).toBe(0);
        expect(morpionPlay(s, 0, 0)).toBeNull();
        const t = morpionPlay(s, 0, 2)!;
        expect(t.board[0]).toBeNull();
        expect(t.board.filter(c => c === 0)).toHaveLength(3);
        expect(morpionFading(t)).toBe(1);
    });

    it("à l'envers : aligner fait perdre ; grande grille : 5 à aligner", () => {
        expect(playAll<MorpionState>(morpionPlay, morpionStart(0, {variant: "envers", grid: "3"}), [0, 3, 1, 4, 2]).winner).toBe(1);
        const s = playAll<MorpionState>(morpionPlay, morpionStart(0, {variant: "classique", grid: "9"}), [0, 9, 1, 10, 2, 11, 3, 12]);
        expect(s.winner).toBeNull();
        expect(morpionPlay(s, 0, 4)!.line).toEqual([0, 1, 2, 3, 4]);
    });
});

describe("morpion ultime : variantes", () => {
    it("conquête : s'arrête quand l'autre ne peut plus revenir, sans alignement", () => {
        const s: UltimeState = {...ultimeStart(0, {variant: "conquete", tie: "nul"}), boards: [0, 0, null, 0, 1, 1, null, null, 1]};
        s.cells[2 * 9] = 0;
        s.cells[2 * 9 + 1] = 0;
        const t = ultimePlay(s, 0, 2 * 9 + 2)!;
        expect(t.boards[2]).toBe(0);
        expect([t.winner, t.line]).toEqual([null, null]);
        const u: UltimeState = {...s, boards: [0, 0, null, 0, 0, 1, null, "draw", 1]};
        expect(ultimePlay(u, 0, 2 * 9 + 2)!.winner).toBe(0);
    });

    it("sans alignement : match nul, ou au plus de petites grilles", () => {
        const last = (tie: "nul" | "grilles") => {
            const s: UltimeState = {...ultimeStart(0, {variant: "classique", tie}), boards: [0, 1, 0, 0, 1, 1, 1, 0, null]};
            s.cells[80] = null;
            s.cells[72] = 0;
            s.cells[76] = 0;
            return ultimePlay(s, 0, 80)!;
        };
        expect(last("nul")).toMatchObject({winner: null, draw: true});
        expect(last("grilles")).toMatchObject({winner: 0, draw: false});
    });
});

describe("quatre en ligne : variantes", () => {
    it("éjection : seulement son jeton du bas, et la colonne descend", () => {
        const s = playAll<QuatreState>(quatrePlay, quatreStart(0, {variant: "ejection", grid: "7x6", align: "4"}), [0, 0, 1, 1]);
        expect(quatreMoves(s)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
        const t = quatrePlay(s, 0, 7)!;
        expect(t.cells[35]).toBe(1);
        expect(t.cells[28]).toBeNull();
        expect(quatrePlay(t, 1, 8)).toBeNull();
        expect(quatrePlay(quatreStart(0), 0, 7)).toBeNull();
    });

    it("à l'envers et 5 à aligner", () => {
        const moves = [0, 0, 1, 1, 2, 2, 3];
        expect(playAll<QuatreState>(quatrePlay, quatreStart(0, {variant: "envers", grid: "7x6", align: "4"}), moves).winner).toBe(1);
        const five = playAll<QuatreState>(quatrePlay, quatreStart(0, {variant: "classique", grid: "9x7", align: "5"}), moves);
        expect(five.winner).toBeNull();
        expect(playAll<QuatreState>(quatrePlay, five, [3, 4]).winner).toBe(0);
    });

    it("récolte : un point par alignement, jusqu'à la grille pleine", () => {
        const s = playAll<QuatreState>(quatrePlay, quatreStart(0, {variant: "recolte", grid: "7x6", align: "4"}), [0, 0, 1, 1, 2, 2, 3]);
        expect(s).toMatchObject({winner: null, points: [1, 0]});
        expect(playAll<QuatreState>(quatrePlay, s, [6, 4]).points).toEqual([2, 0]);
        const random = seeded(3);
        let t = s;
        while (t.winner === null && !t.draw) t = quatrePlay(t, t.turn, quatreMoves(t)[random(quatreMoves(t).length)])!;
        expect(t.cells.every(c => c !== null)).toBe(true);
        expect(t.winner).toBe(t.points[0] === t.points[1] ? null : t.points[0] > t.points[1] ? 0 : 1);
    });
});

describe("Yams : réglages", () => {
    const rules = (over: Partial<ReturnType<typeof defaultSettings<"yams">>>) => yamsRules({...defaultSettings("yams"), ...over});

    it("ordre imposé et feuille éclair", () => {
        expect(yamsOpen(yamsStart(0, 2, rules({variant: "descendante"})), 0)).toEqual(["ones"]);
        const up = yamsStart(0, 2, rules({variant: "montante", rolls: "2"}));
        expect(yamsOpen(up, 0)).toEqual(["chance"]);
        const rolled = yamsPlay(up, 0, {roll: true}, () => 2)!;
        expect(rolled.rollsLeft).toBe(1);
        expect(yamsPlay(rolled, 0, {score: "yams"}, () => 2)).toBeNull();
        expect(yamsPlay(rolled, 0, {score: "chance"}, () => 2)!.sheets[0]!.chance).toBe(15);
        expect(yamsOpen(yamsStart(0, 2, rules({variant: "eclair"})), 0)).toHaveLength(6);
    });

    it("+100 par Yams de plus, seulement après un Yams à 50", () => {
        let s: YamsState = yamsStart(0, 1, rules({extra: "100"}));
        for (const category of ["threes", "yams", "chance", "brelan"]) s = yamsPlay(yamsPlay(s, 0, {roll: true}, () => 2)!, 0, {score: category}, () => 2)!;
        expect(s.extras).toEqual([2]);
        expect(yamsSeatTotal(s, 0)).toBe(15 + 50 + 15 + 15 + 200);
    });
});

describe("Chromo : réglages", () => {
    const rules = (over: Partial<ReturnType<typeof defaultSettings<"chromo">>>) => ({...defaultSettings("chromo"), ...over});

    it("cartes au départ", () => {
        const s = chromoStart(0, 3, seeded(1), rules({hand: "10"}));
        expect(s.hands.every(h => h.length >= 10)).toBe(true);
        expect(s.hands.flat().length + s.deck.length + s.discard.length).toBe(108);
    });

    it("cumul entre cartes identiques seulement", () => {
        const s: ChromoState = {...chromoStart(0, 2, seeded(1), rules({stack: "identique"})), hands: [[104, 19, 1], [2, 3]], turn: 0, discard: [44], color: 1, pending: 2, pendingKind: "plus2"};
        expect(chromoPlay(s, 0, {play: 104, color: 0}, seeded(1))).toBeNull();
        expect(chromoPlay(s, 0, {play: 19}, seeded(1))!.pending).toBe(4);
    });

    it("pioche jusqu'à une carte qui se pose", () => {
        const base = chromoStart(0, 2, seeded(1), rules({draw: "jusqua"}));
        // la carte du dessus de la pioche est la dernière : 28 et 29 (orange), puis 5 (violet)
        const s: ChromoState = {...base, hands: [[30], [31]], turn: 0, discard: [9], color: 0, pending: 0, pendingKind: null, deck: [60, 5, 28, 29]};
        const t = chromoPlay(s, 0, {draw: true}, seeded(1))!;
        expect(t.hands[0]).toEqual([30, 29, 28, 5]);
        expect([t.drawn, t.turn]).toEqual([5, 0]);
    });

    it("élimination : trop de cartes, dehors ; le dernier en jeu gagne", () => {
        const base = chromoStart(0, 3, seeded(1), rules({variant: "elimination"}));
        const full = Array.from({length: CHROMO_LIMIT - 1}, (_, i) => 50 + i);
        const s: ChromoState = {...base, hands: [full, [26], [27]], turn: 0, dir: 1, discard: [9], color: 0, pending: 2, pendingKind: "plus2", deck: [28, 29, 30, 31]};
        const t = chromoPlay(s, 0, {draw: true}, seeded(1))!;
        expect(t).toMatchObject({out: [0], winner: null, turn: 1, pending: 0});
        expect(t.hands[0]).toEqual([]);
        expect(t.hands.flat().length + t.deck.length + t.discard.length).toBe(CHROMO_LIMIT + 6);
        // les tours sautent l'éliminé ; un second éliminé laisse un gagnant
        const u = chromoPlay({...t, hands: [[], full, [27]], turn: 1, pending: 2, pendingKind: "plus2"}, 1, {draw: true}, seeded(1))!;
        expect(u.winner).toBe(2);
        expect(chromoRanks(u)).toEqual([3, 2, 1]);
    });

    it("parties complètes de robots, sans perdre de carte, avec tous les réglages", () => {
        let seed = 0;
        for (const variant of ["classique", "elimination"] as const) for (const stack of ["oui", "identique", "non"] as const) for (const draw of ["une", "jusqua"] as const) {
            const random = seeded(++seed);
            const players = 2 + seed % 5;
            let s = chromoStart(seed, players, random, rules({variant, stack, draw}));
            for (let i = 0; i < 5000 && !chromoOver(s); i++) {
                const next = chromoPlay(s, s.turn, chromoBot(s, 1 + seed % 5, random), random);
                if (!next) throw new Error("coup refusé");
                expect(next.out).not.toContain(next.winner ?? next.turn);
                s = next;
            }
            expect(chromoOver(s)).toBe(true);
            expect(new Set([...s.hands.flat(), ...s.deck, ...s.discard]).size).toBe(108);
            expect([...chromoRanks(s)!].filter(r => r === 1)).toHaveLength(1);
        }
    });
});

describe("robots : toutes les variantes", () => {
    const run = <S extends { turn: number }>(s: S, over: (s: S) => boolean, play: (s: S, seat: number, m: unknown) => S | null, bot: (s: S) => unknown) => {
        for (let i = 0; i < 400 && !over(s); i++) {
            const next = play(s, s.turn, bot(s));
            if (!next) throw new Error("coup refusé");
            s = next;
        }
        expect(over(s)).toBe(true);
    };

    it("morpion", () => {
        for (const variant of ["classique", "ephemere", "envers"] as const) for (const grid of ["3", "4", "5", "9"] as const) {
            run(morpionStart(0, {variant, grid}), s => s.winner !== null || s.draw, morpionPlay, s => morpionBot(s, s.turn === 0 ? 5 : 3, seeded(s.moves)));
        }
    }, 60_000);

    it("quatre en ligne", () => {
        for (const variant of ["ejection", "envers", "recolte"] as const) for (const grid of ["7x6", "9x7"] as const) {
            run(quatreStart(0, {variant, grid, align: "4"}), s => s.winner !== null || s.draw, quatrePlay, s => quatreBot(s, s.turn === 0 ? 5 : 2, seeded(s.moves)));
        }
    }, 60_000);

    it("morpion ultime et Yams", () => {
        run(ultimeStart(0, {variant: "conquete", tie: "nul"}), s => s.winner !== null || s.draw, ultimePlay, s => ultimeBot(s, 3, seeded(s.last ?? 0)));
        for (const variant of ["descendante", "montante", "eclair"] as const) {
            const random = seeded(4);
            run(yamsStart(0, 2, rulesOf(variant)), s => s.over, (s, seat, m) => yamsPlay(s, seat, m, random), s => yamsBot(s, 3, random));
        }
    }, 60_000);
    const rulesOf = (variant: "descendante" | "montante" | "eclair") => yamsRules({...defaultSettings("yams"), variant, rolls: "4"});
});

describe("salon : réglages et séries", () => {
    const setup = (game: SettingsGame) => {
        const queue: (() => void)[] = [];
        const schedule: Schedule = fn => void queue.push(fn);
        const rooms = createRooms(Date.now, schedule);
        const {code, token: a} = rooms.create(game, {userId: null, name: "Alice"});
        const {token: b} = rooms.join(code, {userId: null, name: "Bob"}, null);
        const win = (seat: number) => {
            const s = () => rooms.view(code, a).state as MorpionState;
            const cells = {[seat]: [0, 1, 2], [1 - seat]: [3, 4, 8]};
            while (rooms.view(code, a).phase === "playing" && !rooms.view(code, a).series?.between) {
                const turn = s().turn;
                rooms.play(code, turn === 0 ? a : b, cells[turn]!.shift());
            }
        };
        return {rooms, code, a, b, queue, win};
    };

    it("seul le chef règle, au salon d'attente ; chaque jeu garde ses réglages", () => {
        const {rooms, code, a, b} = setup("morpion");
        expect(() => rooms.configure(code, b, {variant: "envers"})).toThrow(/chef/);
        rooms.configure(code, a, {variant: "envers", grid: "4"});
        rooms.choose(code, a, "yams");
        expect(rooms.view(code, b).settings).toEqual(defaultSettings("yams"));
        rooms.choose(code, a, "morpion");
        expect(rooms.view(code, b).settings).toMatchObject({variant: "envers", grid: "4"});
        rooms.start(code, a);
        expect((rooms.view(code, a).state as MorpionState).board).toHaveLength(16);
        expect(() => rooms.configure(code, a, {})).toThrow(/salon d'attente/);
    });

    it("match en 2 victoires : les parties s'enchaînent, le perdant commence", () => {
        const {rooms, code, a, queue, win} = setup("morpion");
        rooms.configure(code, a, {match: "2", first: "perdant"});
        rooms.start(code, a);
        win(0);
        let v = rooms.view(code, a);
        expect(v).toMatchObject({phase: "playing", result: null, series: {tally: [1, 0], between: true}, scores: {}});
        queue.shift()!();
        v = rooms.view(code, a);
        expect(v.series!.between).toBe(false);
        expect((v.state as MorpionState).turn).toBe(1);
        win(0);
        v = rooms.view(code, a);
        expect(v).toMatchObject({phase: "lobby", series: null, scores: {[v.you!]: 1}, result: {series: {unit: "wins", target: 2}}});
        expect(v.result!.players.map(p => [p.name, p.points])).toEqual([["Alice", 2], ["Bob", 0]]);
    });

    it("retour au salon entre deux parties : la suivante ne se lance pas", () => {
        const {rooms, code, a, queue, win} = setup("morpion");
        rooms.configure(code, a, {match: "3"});
        rooms.start(code, a);
        win(1);
        rooms.lobby(code, a);
        queue.forEach(fn => fn());
        expect(rooms.view(code, a)).toMatchObject({phase: "lobby", series: null, state: null});
    });

    it("course aux points de Chromo entre robots, jusqu'à 200", () => {
        const {rooms, code, a, b, queue} = setup("chromo");
        rooms.leave(code, b);
        rooms.addBot(code, a, 3);
        rooms.addBot(code, a, 3);
        rooms.addBot(code, a, 3);
        rooms.configure(code, a, {variant: "points", target: "200"});
        rooms.start(code, a);
        for (let i = 0; i < 20_000 && rooms.view(code, a).phase === "playing"; i++) {
            const v = rooms.view(code, a);
            const s = v.state as {turn: number; hand: number[]; hasDrawn: boolean; winner: number | null};
            if (!v.series!.between && s.turn === 0) rooms.play(code, a, s.hasDrawn ? {keep: true} : {draw: true});
            else queue.shift()!();
        }
        const {result} = rooms.view(code, a);
        expect(result!.series).toEqual({unit: "points", target: 200});
        expect(result!.players[0]!.points).toBeGreaterThanOrEqual(200);
        expect(result!.players[0]!.rank).toBe(1);
    });
});

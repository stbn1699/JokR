import {describe, expect, it} from "vitest";
import {randomInt} from "node:crypto";
import {morpionPlay, morpionStart, type MorpionState} from "../morpion.js";
import {quatrePlay, quatreStart, type QuatreState} from "../quatreEnLigne.js";
import {ultimePlay, ultimeStart} from "../morpionUltime.js";
import {yamsPlay, yamsStart, type YamsState, yamsTotal} from "../yams.js";
import {presidentPlay, presidentStart} from "../president.js";
import {morpionBot, quatreBot, ultimeBot} from "./duels.js";
import {yamsBot} from "./yams.js";
import {presidentBot} from "./president.js";
import {createRooms, type Schedule} from "../../services/rooms.js";

const random = (max: number) => randomInt(max);

// Partie à deux robots : niveau de la place 0 contre niveau de la place 1 ; gagnant (null : nul)
function duel<S extends { turn: number; winner: 0 | 1 | null; draw: boolean }>(
    start: S, play: (s: S, seat: number, m: unknown) => S | null, bot: (s: S, level: number, r: typeof random) => unknown, levels: [number, number],
): 0 | 1 | null {
    let s = start;
    for (let i = 0; i < 200 && s.winner === null && !s.draw; i++) {
        const next = play(s, s.turn, bot(s, levels[s.turn]!, random));
        if (!next) throw new Error("coup refusé");
        s = next;
    }
    return s.winner;
}

describe("robots des jeux à deux", () => {
    it("l'Expert ne perd jamais au morpion", () => {
        for (let i = 0; i < 20; i++) {
            expect(duel<MorpionState>(morpionStart(i), morpionPlay, morpionBot, [5, 1 + (i % 5)])).not.toBe(1);
        }
    });

    it("l'Expert bat le Débutant au quatre en ligne", () => {
        let wins = 0;
        for (let i = 0; i < 6; i++) if (duel<QuatreState>(quatreStart(i), quatrePlay, quatreBot, [5, 1]) === 0) wins++;
        expect(wins).toBeGreaterThanOrEqual(5);
    });

    it("joue des parties complètes de morpion ultime à tous les niveaux", () => {
        for (let level = 1; level <= 5; level++) duel(ultimeStart(level), ultimePlay, ultimeBot, [level, 3]);
    });
});

describe("robot du Yams", () => {
    function solo(level: number): number {
        let s: YamsState = yamsStart(0, 1);
        for (let i = 0; i < 400 && !s.over; i++) {
            const next = yamsPlay(s, 0, yamsBot(s, level, random), random);
            if (!next) throw new Error("coup refusé");
            s = next;
        }
        expect(s.over).toBe(true);
        return yamsTotal(s.sheets[0]!);
    }

    it("finit la feuille à tous les niveaux, et l'Expert marque bien plus que le Débutant", () => {
        for (let level = 1; level <= 5; level++) solo(level);
        const average = (level: number) => Array.from({length: 6}, () => solo(level)).reduce((a, b) => a + b, 0) / 6;
        expect(average(5)).toBeGreaterThan(average(1) + 40);
    });
});

describe("robot du Président", () => {
    it("finit des parties à 3 à 8 joueurs sans coup refusé", () => {
        for (let players = 3; players <= 8; players++) {
            let s = presidentStart(players, random);
            for (let i = 0; i < 2000 && !s.over; i++) {
                const next = presidentPlay(s, s.turn, presidentBot(s, 1 + (s.turn % 5), random));
                if (!next) throw new Error("coup refusé");
                s = next;
            }
            expect(s.over).toBe(true);
        }
    });
});

describe("robots dans un salon", () => {
    it("le chef ajoute des robots qui jouent tout seuls ; sans humain, le salon ferme", () => {
        const queue: (() => void)[] = [];
        const schedule: Schedule = fn => void queue.push(fn);
        const rooms = createRooms(Date.now, schedule);
        const {code, token} = rooms.create("quatre", {userId: null, name: "Alice"});
        rooms.addBot(code, token, 5);
        rooms.addBot(code, token, 2);
        const lobby = rooms.view(code, token);
        expect(lobby.members.map(m => [m.name, m.bot, m.seat])).toEqual([["Alice", null, 0], ["Bip", 5, 1], ["Pixel", 2, null]]);

        // Alice laisse sa place à Pixel et regarde les deux robots jouer
        rooms.swap(code, token, lobby.members[0]!.id, lobby.members[2]!.id);
        rooms.start(code, token);
        for (let i = 0; i < 200 && queue.length; i++) queue.shift()!();
        const end = rooms.view(code, token);
        expect(end.phase).toBe("lobby");
        expect(end.result!.players.map(p => p.name).sort()).toEqual(["Bip", "Pixel"]);

        rooms.removeBot(code, token, end.members[1]!.id);
        expect(rooms.view(code, token).members).toHaveLength(2);
        rooms.leave(code, token);
        expect(rooms.size()).toBe(0);
    });
});

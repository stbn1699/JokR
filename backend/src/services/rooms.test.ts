import {describe, expect, it} from "vitest";
import {cleanCode, cleanName, createRooms, IDLE_MS, ONLINE_MS} from "./rooms.js";
import {morpionPlay, morpionStart, type MorpionState} from "../utils/morpion.js";

const guest = (name: string) => ({userId: null, name});

describe("morpion", () => {
    it("alterne les joueurs et trouve la ligne gagnante", () => {
        let s: MorpionState = morpionStart(0);
        for (const [seat, cell] of [[0, 0], [1, 3], [0, 1], [1, 4], [0, 2]] as const) s = morpionPlay(s, seat, cell)!;
        expect(s.winner).toBe(0);
        expect(s.line).toEqual([0, 1, 2]);
        expect(morpionPlay(s, 1, 8)).toBeNull();
    });

    it("refuse un coup hors tour, sur une case prise ou invalide", () => {
        const s = morpionStart(1);
        expect(s.turn).toBe(1);
        expect(morpionPlay(s, 0, 4)).toBeNull();
        const t = morpionPlay(s, 1, 4)!;
        expect(morpionPlay(t, 0, 4)).toBeNull();
        expect(morpionPlay(t, 0, 9)).toBeNull();
        expect(morpionPlay(t, 0, "1")).toBeNull();
    });

    it("voit le match nul", () => {
        let s = morpionStart(0);
        for (const cell of [0, 1, 2, 4, 3, 5, 7, 6, 8]) s = morpionPlay(s, s.turn, cell)!;
        expect(s.draw).toBe(true);
        expect(s.winner).toBeNull();
    });
});

describe("salons", () => {
    it("valide les pseudos et les codes", () => {
        expect(cleanName("  Bob   Lé ")).toBe("Bob Lé");
        expect(cleanName("a")).toBeNull();
        expect(cleanName("<script>")).toBeNull();
        expect(cleanCode("abc23")).toBe("ABC23");
        expect(cleanCode("ABCD0")).toBeNull();
    });

    it("attend le chef, assoit les premiers arrivés, donne le résultat et relance", () => {
        const rooms = createRooms();
        const {code, token: a} = rooms.create("morpion", guest("Alice"));
        expect(() => rooms.start(code, a)).toThrow(/2 joueurs/);
        const {token: b} = rooms.join(code, guest("Bob"), null);
        const {token: c} = rooms.join(code, guest("Chloé"), null);
        expect(rooms.view(code, a).phase).toBe("lobby");
        expect(rooms.view(code, a).state).toBeNull();
        expect(() => rooms.start(code, b)).toThrow(/chef/);
        rooms.start(code, a);
        const v = rooms.view(code, c);
        expect(v.phase).toBe("playing");
        expect(v.members.map(m => m.seat)).toEqual([0, 1, null]);
        expect((v.state as MorpionState).turn).toBe(0);
        expect(() => rooms.choose(code, a, "morpion")).toThrow(/salon d'attente/);

        expect(() => rooms.play(code, c, 0)).toThrow(/regardes/);
        expect(() => rooms.play(code, b, 0)).toThrow(/impossible/);
        for (const [t, cell] of [[a, 0], [b, 3], [a, 1], [b, 4], [a, 2]] as const) rooms.play(code, t, cell);
        const end = rooms.view(code, a);
        const [alice, bob, chloe] = end.members.map(m => m.id);
        expect(end).toMatchObject({phase: "lobby", state: null, round: 1, scores: {[alice!]: 1}});
        expect(end.result!.players.map(p => [p.name, p.rank])).toEqual([["Alice", 1], ["Bob", 2]]);
        expect(end.result!.audience).toEqual([alice, bob, chloe]);
        expect(end.members.map(m => m.seat)).toEqual([0, 1, null]);

        // nouvelle partie : l'autre joueur commence, le résultat disparaît
        rooms.start(code, a);
        const next = rooms.view(code, a);
        expect((next.state as MorpionState).turn).toBe(1);
        expect(next.result).toBeNull();

        rooms.lobby(code, a);
        expect(rooms.view(code, a)).toMatchObject({phase: "lobby", state: null, capacity: 2, result: null});
    });

    it("garde la place au retour et refuse un pseudo déjà pris", () => {
        const rooms = createRooms();
        const {code, token} = rooms.create("morpion", {userId: "u1", name: "Alice", avatar: null});
        expect(rooms.join(code, {userId: "u1", name: "Alice", avatar: null}, null).token).toBe(token);
        expect(() => rooms.join(code, guest("alice"), null)).toThrow(/déjà pris/);
    });

    it("laisse le chef échanger un joueur et un spectateur, puis assoit le spectateur choisi", () => {
        const rooms = createRooms();
        const {code, token: a} = rooms.create("morpion", guest("Alice"));
        const {token: b} = rooms.join(code, guest("Bob"), null);
        rooms.join(code, guest("Chloé"), null);
        const [alice, bob, chloe] = rooms.view(code, a).members.map(m => m.id);
        expect(() => rooms.swap(code, b, bob, chloe)).toThrow(/chef/);
        expect(() => rooms.swap(code, a, chloe, bob)).toThrow(/impossible/);
        rooms.swap(code, a, bob, chloe);
        expect(rooms.view(code, a).seats).toEqual([alice, chloe]);
        rooms.start(code, a);
        expect(() => rooms.play(code, b, 0)).toThrow(/regardes/);
        expect(() => rooms.swap(code, a, chloe, bob)).toThrow(/salon d'attente/);
    });

    it("revient au salon d'attente quand un joueur part, passe le chef et ferme le salon vide", () => {
        const rooms = createRooms();
        const {code, token: a} = rooms.create("morpion", guest("Alice"));
        const {token: b} = rooms.join(code, guest("Bob"), null);
        const {token: c} = rooms.join(code, guest("Chloé"), null);
        rooms.start(code, a);
        rooms.leave(code, a);
        const v = rooms.view(code, c);
        expect(v.phase).toBe("lobby");
        expect(v.hostId).toBe(v.members[0]!.id);
        rooms.start(code, b);
        rooms.leave(code, c);
        expect(rooms.view(code, b).phase).toBe("lobby");
        rooms.leave(code, b);
        expect(() => rooms.view(code, null)).toThrow(/n'existe pas/);
    });

    it("réveille les clients qui attendent et suit la présence", async () => {
        let t = 0;
        const rooms = createRooms(() => t);
        const {code, token: a} = rooms.create("morpion", guest("Alice"));
        const version = rooms.view(code, a).version;
        const waiting = rooms.wait(code, version, new AbortController().signal, 10_000);
        rooms.join(code, guest("Bob"), null);
        await waiting;
        expect(rooms.view(code, a).version).toBeGreaterThan(version);

        t = ONLINE_MS + 1;
        rooms.view(code, a);
        rooms.sweep();
        expect(rooms.view(code, a).members.map(m => m.online)).toEqual([true, false]);
        t += IDLE_MS + 1;
        rooms.sweep();
        expect(rooms.size()).toBe(0);
    });
});

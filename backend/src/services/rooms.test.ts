import {describe, expect, it} from "vitest";
import {cleanCode, cleanName, ABSENT_MS, createRooms, EMPTY_MS, IDLE_MS, ONLINE_MS} from "./rooms.js";
import {footPlay, type FootState} from "../utils/foot.js";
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

    it("montre à tous les signes du morpion de chaque joueur, jusqu'au plateau final", () => {
        const rooms = createRooms();
        const {code, token: a} = rooms.create("morpion", {userId: "u1", name: "Alice", avatar: null, marks: "signes-glace"});
        const {token: b} = rooms.join(code, {userId: "u2", name: "Bob", avatar: null}, null);
        rooms.start(code, a);
        // choisi dans la boutique en pleine partie : vu tout de suite
        rooms.setStyle("u2", "mark-style", "signes-glace");
        expect(rooms.view(code, a).members[1]!.marks).toBe("signes-glace");
        rooms.setStyle("u2", "mark-style", null);
        // Bob voit la glace d'Alice, et garde son crayon
        expect(rooms.view(code, b).members.map(m => m.marks)).toEqual(["signes-glace", null]);
        const first = (rooms.view(code, a).state as { turn: number }).turn;
        const tokens = first === 0 ? [a, b] : [b, a];
        [0, 3, 1, 4, 2].forEach((cell, i) => rooms.play(code, tokens[i % 2]!, cell));
        const {players} = rooms.view(code, b).result!;
        expect(players.find(p => p.name === "Alice")!.marks).toBe("signes-glace");
        expect(players.find(p => p.name === "Bob")!.marks).toBeNull();
    });

    it("montre à tous les jetons du quatre en ligne de chaque joueur, jusqu'au plateau final", () => {
        const rooms = createRooms();
        const {code, token: a} = rooms.create("quatre", {userId: "u1", name: "Alice", avatar: null, discs: "palets-metal"});
        const {token: b} = rooms.join(code, {userId: "u2", name: "Bob", avatar: null, marks: "signes-feu"}, null);
        rooms.start(code, a);
        rooms.setStyle("u2", "disc-style", "palets-gemme");
        // les signes du morpion ne changent pas avec les jetons
        expect(rooms.view(code, a).members.map(m => [m.discs, m.marks])).toEqual([["palets-metal", null], ["palets-gemme", "signes-feu"]]);
        // changés ailleurs : pris en revenant dans le salon
        rooms.join(code, {userId: "u1", name: "Alice", avatar: null, discs: "palets-biscuit"}, a);
        const first = (rooms.view(code, a).state as { turn: number }).turn;
        const tokens = first === 0 ? [a, b] : [b, a];
        [0, 1, 0, 1, 0, 1, 0].forEach((col, i) => rooms.play(code, tokens[i % 2]!, col));
        const {players} = rooms.view(code, b).result!;
        expect(players.find(p => p.name === "Alice")!.discs).toBe("palets-biscuit");
        expect(players.find(p => p.name === "Bob")!.discs).toBe("palets-gemme");
    });

    it("montre les dés de la boutique de chaque joueur (Yams), repris en revenant dans le salon", () => {
        const rooms = createRooms();
        const {code, token: a} = rooms.create("yams", {userId: "u1", name: "Alice", avatar: null, dice: "dice-or"});
        rooms.join(code, guest("Bob"), null);
        rooms.addBot(code, a, 2);
        const [alice, bob, bot] = rooms.view(code, a).members;
        expect(alice!.dice).toBe("dice-or");
        expect(bob!.dice).toBeNull();
        expect(bot!.dice).toBeNull();
        // Alice a changé de dés dans la boutique : pris quand elle revient
        rooms.join(code, {userId: "u1", name: "Alice", avatar: null, dice: "dice-jade"}, a);
        expect(rooms.view(code, a).members[0]!.dice).toBe("dice-jade");
    });

    // salon avec une horloge et des coups de robot déclenchés à la main
    function clocked() {
        const queue: (() => void)[] = [];
        const clock = {t: 0};
        const rooms = createRooms(() => clock.t, fn => void queue.push(fn));
        return {clock, rooms, queue, runBots: () => { for (const fn of queue.splice(0)) fn(); }};
    }

    it("fait jouer un robot à la place d'un joueur absent, jusqu'à son retour", () => {
        const {clock, rooms, queue, runBots} = clocked();
        const {code, token: a} = rooms.create("morpion", guest("Alice"));
        const {token: b} = rooms.join(code, guest("Bob"), null);
        rooms.start(code, a);
        const signs = () => (rooms.view(code, a).state as MorpionState).board.filter(c => c !== null).length;
        rooms.play(code, a, 0);
        // Bob hors ligne, mais pas encore absent : on l'attend
        clock.t = ABSENT_MS - 1;
        rooms.view(code, a);
        rooms.sweep();
        expect(rooms.view(code, a).members[1]).toMatchObject({online: false, replaced: false});
        expect(queue).toHaveLength(0);
        clock.t = ABSENT_MS;
        rooms.sweep();
        expect(rooms.view(code, a).members[1]!.replaced).toBe(true);
        runBots();
        expect(signs()).toBe(2);
        expect((rooms.view(code, a).state as MorpionState).turn).toBe(0);

        // il revient pendant que son robot réfléchit : c'est lui qui joue
        const free = () => (rooms.view(code, a).state as MorpionState).board.findIndex(c => c === null);
        rooms.play(code, a, free());
        expect(queue).toHaveLength(1);
        expect(rooms.view(code, b).members[1]).toMatchObject({online: true, replaced: false});
        runBots();
        expect(signs()).toBe(3);
        rooms.play(code, b, free());
        expect(signs()).toBe(4);
    });

    it("ne remplace personne quand tous les humains sont partis", () => {
        const {clock, rooms, queue} = clocked();
        const {code, token: a} = rooms.create("morpion", guest("Alice"));
        rooms.join(code, guest("Bob"), null);
        rooms.start(code, a);
        clock.t = ABSENT_MS * 2;
        rooms.sweep();
        expect(rooms.adminView(code).members.map(m => m.replaced)).toEqual([false, false]);
        expect(queue).toHaveLength(0);
    });

    it("réveille le robot suivant quand l'absent est revenu jouer avant son robot", () => {
        const {clock, rooms, queue, runBots} = clocked();
        const {code, token: a} = rooms.create("yams", guest("Alice"));
        rooms.join(code, guest("Bob"), null);
        rooms.addBot(code, a, 1);
        const {token: c} = rooms.join(code, guest("Chloé"), null);
        rooms.start(code, a);
        clock.t = ABSENT_MS;
        rooms.view(code, c);
        rooms.sweep();
        // tour d'Alice, absente : son robot est prévu ; elle revient et finit son tour, puis c'est à Bob, toujours absent
        expect(queue).toHaveLength(1);
        rooms.play(code, a, {roll: true});
        rooms.play(code, a, {score: "chance"});
        expect((rooms.view(code, a).state as { turn: number }).turn).toBe(1);
        runBots();
        expect(queue).toHaveLength(1);
    });

    it("donne le rôle de chef à un présent, et le rend au retour du chef", () => {
        const {clock, rooms} = clocked();
        const {code, token: a} = rooms.create("chromo", guest("Alice"));
        rooms.join(code, guest("Bob"), null);
        const {token: c} = rooms.join(code, guest("Chloé"), null);
        rooms.start(code, a);
        const [alice, , chloe] = rooms.view(code, a).members.map(m => m.id);
        clock.t = ABSENT_MS;
        rooms.view(code, c);
        rooms.sweep();
        expect(rooms.view(code, c).hostId).toBe(chloe);
        rooms.lobby(code, c);
        expect(rooms.view(code, c).phase).toBe("lobby");
        expect(rooms.view(code, a).hostId).toBe(alice);
        expect(() => rooms.start(code, c)).toThrow(/chef/);
    });

    it("ferme un salon où plus aucun humain n'est connecté depuis 15 minutes", () => {
        let t = 0;
        const rooms = createRooms(() => t, () => undefined);
        const {code, token: a} = rooms.create("morpion", guest("Alice"));
        rooms.addBot(code, a, 3);
        const {code: other, token: b} = rooms.create("morpion", guest("Bob"));
        // Alice ferme son onglet ; Bob revient régulièrement
        for (t = 20_000; t < EMPTY_MS; t += 20_000) rooms.view(other, b);
        t = EMPTY_MS;
        rooms.view(other, b);
        rooms.sweep();
        expect(rooms.size()).toBe(2);
        expect(rooms.adminView(code).emptyClosesAt).toBe(EMPTY_MS);
        expect(rooms.adminView(other).emptyClosesAt).toBeNull();
        t = EMPTY_MS + 1;
        rooms.view(other, b);
        rooms.sweep();
        expect(rooms.adminList().map(r => r.code)).toEqual([other]);
    });
});

describe("foot de palets en salon", () => {
    // la minuterie en cours sonne (les anciennes n'ont plus d'effet)
    function setup() {
        const timers: (() => void)[] = [];
        const rooms = createRooms(() => 1_000_000, fn => void timers.push(fn));
        const {code, token} = rooms.create("foot", guest("Ana"));
        const tokens = [token, rooms.join(code, guest("Bob"), null).token];
        rooms.start(code, token);
        const view = (seat: number) => rooms.view(code, tokens[seat]!);
        return {
            rooms, code, tokens, view, state: (seat = 0) => view(seat).state as FootState,
            ring: () => { for (const fn of timers.splice(0)) fn(); },
        };
    }
    const choice = {attack: "1-2-3", defence: "1-4-1"} as const;

    it("garde secrète la formation de l'autre, puis lance le match quand les deux ont choisi", () => {
        const t = setup();
        expect(t.view(0).clock!.ms).toBe(30_000);
        t.rooms.play(t.code, t.tokens[1]!, choice);
        expect(t.state(0)).toMatchObject({phase: "formation", ready: [false, true]});
        expect(t.state(0).formations[1]).not.toEqual(choice);
        expect(t.state(1).formations[1]).toEqual(choice);
        t.rooms.play(t.code, t.tokens[0]!, choice);
        expect(t.state(0)).toMatchObject({phase: "play", score: [0, 0]});
        // 25 secondes, après le temps de découvrir les formations
        expect(t.view(0).clock!.ms).toBe(26_200);
    });

    it("se joue jusqu'au bout contre un robot, même si l'humain laisse passer ses tours", () => {
        const timers: (() => void)[] = [];
        const rooms = createRooms(() => 1_000_000, fn => void timers.push(fn));
        const {code, token} = rooms.create("foot", guest("Ana"));
        rooms.addBot(code, token, 5);
        rooms.configure(code, token, {goals: "1"});
        rooms.start(code, token);
        for (let i = 0; i < 400 && rooms.view(code, token).phase === "playing"; i++) for (const fn of timers.splice(0)) fn();
        expect(rooms.view(code, token).result!.players.find(p => p.rank === 1)!.name).not.toBe("Ana");
    });

    it("passe le tour quand le temps est écoulé, et refuse le tir arrivé trop tard", () => {
        const t = setup();
        t.ring();
        expect(t.state().phase).toBe("play");
        const {turn} = t.state();
        const move = {piece: turn === 0 ? 1 : 7, dir: {x: 0, y: 1}, power: 0.3};
        expect(footPlay(t.state(), turn, move)).not.toBeNull();
        t.ring();
        expect(t.state().turn).toBe(1 - turn);
        expect(() => t.rooms.play(t.code, t.tokens[turn]!, move)).toThrow();
    });
});

describe("administration des salons", () => {
    it("regarde la partie sans être vu, exclut, change de chef, ramène au salon et ferme", () => {
        const rooms = createRooms();
        const {code, token: a} = rooms.create("morpion", {userId: "u1", name: "Alice", avatar: null});
        const {token: b} = rooms.join(code, guest("Bob"), null);
        rooms.join(code, guest("Chloé"), null);
        rooms.start(code, a);
        rooms.play(code, a, 4);

        const version = rooms.view(code, a).version;
        const seen = rooms.adminView(code);
        expect((seen.state as MorpionState).board[4]).not.toBeNull();
        expect(seen.you).toBeNull();
        expect(seen.members).toHaveLength(3);
        // regarder ne change rien pour les joueurs
        expect(rooms.view(code, a).version).toBe(version);
        expect(rooms.adminList()).toHaveLength(1);

        const [alice, bob, chloe] = seen.members.map(m => m.id);
        rooms.adminHost(code, bob);
        expect(rooms.view(code, a).hostId).toBe(bob);
        rooms.adminLobby(code);
        expect(rooms.view(code, a).phase).toBe("lobby");

        // exclue, Alice ne peut plus revenir, ni avec son jeton ni avec son compte
        rooms.adminKick(code, alice);
        expect(rooms.view(code, a).you).toBeNull();
        expect(() => rooms.join(code, {userId: "u1", name: "Alice", avatar: null}, null)).toThrow(/exclu/);
        expect(() => rooms.join(code, guest("Alice2"), a)).toThrow(/exclu/);
        expect(rooms.view(code, b).members.map(m => m.id)).toEqual([bob, chloe]);
        expect(() => rooms.adminKick(code, alice)).toThrow(/plus dans le salon/);

        rooms.adminClose(code);
        expect(() => rooms.view(code, b)).toThrow(/n'existe pas/);
    });
});

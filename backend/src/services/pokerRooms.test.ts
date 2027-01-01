import {describe, expect, it} from "vitest";
import type {PokerTableState} from "../utils/pokerTable.js";
import type {PokerBank} from "./pokerBank.js";
import {createRooms, type RoomGameCode, splitPot} from "./rooms.js";

const account = (name: string) => ({userId: name, name, avatar: null});

// Banque de test : comptes en mémoire, et les caves posées comme dans la table poker_stakes
function fakeBank(credits: Record<string, number>) {
    const stakes = new Map<string, number>();
    const bank: PokerBank = {
        async open(table, users, cave) {
            const broke = users.filter(u => credits[u]! < cave);
            if (broke.length) return {ok: false, broke};
            for (const u of users) {
                credits[u]! -= cave;
                stakes.set(`${table}/${u}`, cave);
            }
            return {ok: true};
        },
        async save(table, stacks) {
            for (const {userId, stack} of stacks) if (stakes.has(`${table}/${userId}`)) stakes.set(`${table}/${userId}`, stack);
        },
        async pay(table, userId, stack) {
            if (stakes.delete(`${table}/${userId}`)) credits[userId]! += stack;
        },
    };
    return {bank, credits, stakes};
}

function setup(names: string[], credits: Record<string, number>, game: RoomGameCode = "poker") {
    const timers: (() => void)[] = [];
    const money = fakeBank(credits);
    let closing = false;
    const rooms = createRooms(Date.now, fn => void timers.push(fn), {bank: money.bank, closing: () => closing});
    const {code, token} = rooms.create(game, account(names[0]!));
    const tokens = [token, ...names.slice(1).map(n => rooms.join(code, account(n), null).token)];
    const state = () => rooms.view(code, tokens[0]!).state as PokerTableState;
    // la minuterie en cours sonne (les anciennes n'ont plus d'effet)
    const ring = () => { for (const fn of timers.splice(0)) fn(); };
    const flush = () => new Promise(r => setTimeout(r, 0));
    return {rooms, code, tokens, state, ring, flush, ...money, close: () => { closing = true; }};
}

describe("poker pour des crédits", () => {
    it("retire la cave de ceux qui l'ont acceptée, et rend à chacun ses jetons à la fin", async () => {
        const t = setup(["a", "b", "c"], {a: 500, b: 250, c: 900});
        const [a, b] = t.tokens as [string, string, string];
        await expect(t.rooms.launch(t.code, a)).rejects.toThrow(/au moins 2/);
        expect(() => t.rooms.stake(t.code, a, 100)).toThrow(/vient de changer/);
        t.rooms.stake(t.code, a, 200);
        t.rooms.stake(t.code, b, 200);
        expect(() => t.rooms.start(t.code, a)).toThrow(/crédits/);
        await t.rooms.launch(t.code, a);
        // c n'a rien accepté : il regarde, sans rien payer
        expect(t.rooms.view(t.code, a).seats).toHaveLength(2);
        expect(t.credits).toEqual({a: 300, b: 50, c: 900});

        // premier à parler : il se couche, puis le chef arrête la table
        const first = state(t).turn;
        t.rooms.play(t.code, t.tokens[first]!, {type: "fold"});
        await t.flush();
        expect([...t.stakes.values()].sort()).toEqual([198, 202]);
        t.rooms.lobby(t.code, a);
        await t.flush();
        expect(t.rooms.view(t.code, a).phase).toBe("lobby");
        expect(t.credits.a! + t.credits.b!).toBe(750);
        expect(Math.abs(t.credits.a! - 500)).toBe(2);
        expect(t.stakes.size).toBe(0);
        // la prochaine table demande de nouveau l'accord de chacun
        expect(t.rooms.view(t.code, a).members.some(m => m.staked)).toBe(false);
    });

    it("ne lance rien si quelqu'un n'a pas assez, si la cave change, ou avec un robot ou un invité", async () => {
        const t = setup(["a", "b"], {a: 500, b: 150});
        const [a, b] = t.tokens as [string, string];
        t.rooms.stake(t.code, a, 200);
        t.rooms.stake(t.code, b, 200);
        await expect(t.rooms.launch(t.code, a)).rejects.toThrow(/Pas assez.*b/);
        expect(t.credits).toEqual({a: 500, b: 150});
        t.rooms.configure(t.code, a, {cave: "100"});
        await expect(t.rooms.launch(t.code, a)).rejects.toThrow(/au moins 2/);
        t.rooms.addBot(t.code, a, 3);
        t.rooms.stake(t.code, a, 100);
        t.rooms.stake(t.code, b, 100);
        await expect(t.rooms.launch(t.code, a)).rejects.toThrow(/robots/);
        const {token: g} = t.rooms.join(t.code, {userId: null, name: "Invité"}, null);
        expect(() => t.rooms.stake(t.code, g, 100)).toThrow(/compte/);
    });

    it("arrêter la table en pleine main ne fait pas récupérer ses mises", async () => {
        const t = setup(["a", "b"], {a: 200, b: 200});
        const [a, b] = t.tokens as [string, string];
        for (const token of [a, b]) t.rooms.stake(t.code, token, 200);
        await t.rooms.launch(t.code, a);
        t.rooms.play(t.code, t.tokens[state(t).turn]!, {type: "raise", to: 50});
        t.rooms.lobby(t.code, a);
        expect(t.rooms.view(t.code, a)).toMatchObject({phase: "playing", state: {closing: true}});
        const last = state(t).turn;
        t.rooms.play(t.code, t.tokens[last]!, {type: "fold"});
        t.ring();
        await t.flush();
        expect(t.rooms.view(t.code, a).phase).toBe("lobby");
        expect(t.credits[last === 0 ? "a" : "b"]).toBe(198);
        expect(t.credits.a! + t.credits.b!).toBe(400);
    });

    it("partir en pleine main paie les jetons restants une seule fois, et la table continue", async () => {
        const t = setup(["a", "b", "c"], {a: 200, b: 200, c: 200});
        for (const token of t.tokens) t.rooms.stake(t.code, token, 200);
        await t.rooms.launch(t.code, t.tokens[0]!);
        const seat = state(t).turn;
        const name = ["a", "b", "c"][seat]!;
        t.rooms.play(t.code, t.tokens[seat]!, {type: "raise", to: 60});
        t.rooms.leave(t.code, t.tokens[seat]!);
        await t.flush();
        expect(t.credits[name]).toBe(138);
        const other = t.tokens.find((_, i) => i !== seat)!;
        const v = t.rooms.view(t.code, other);
        expect(v.phase).toBe("playing");
        expect(v.gone.map(m => m.name)).toEqual([name]);
        // il revient dans le salon : spectateur, sans ses anciennes cartes
        const {token: again} = t.rooms.join(t.code, account(name), null);
        expect((t.rooms.view(t.code, again).state as PokerTableState).players.every(p => p.cards.every(c => c === null))).toBe(true);
        t.rooms.adminClose(t.code);
        await t.flush();
        expect(Object.values(t.credits).reduce((x, y) => x + y)).toBeLessThanOrEqual(600);
        expect(t.stakes.size).toBe(0);
        expect(t.credits[name]).toBe(138);
    });

    it("fermer le salon annule la main et rend toutes les mises", async () => {
        const t = setup(["a", "b"], {a: 200, b: 200});
        for (const token of t.tokens) t.rooms.stake(t.code, token, 200);
        await t.rooms.launch(t.code, t.tokens[0]!);
        t.rooms.play(t.code, t.tokens[state(t).turn]!, {type: "raise", to: 198});
        t.rooms.adminClose(t.code);
        await t.flush();
        expect(t.credits).toEqual({a: 200, b: 200});
    });

    it("rembourse tout le monde si un joueur part pendant que les caves sont retirées", async () => {
        const t = setup(["a", "b"], {a: 200, b: 200});
        for (const token of t.tokens) t.rooms.stake(t.code, token, 200);
        const launching = t.rooms.launch(t.code, t.tokens[0]!);
        expect(() => t.rooms.configure(t.code, t.tokens[0]!, {})).toThrow(/se lance/);
        t.rooms.leave(t.code, t.tokens[1]!);
        await expect(launching).rejects.toThrow(/partir/);
        await t.flush();
        expect(t.credits).toEqual({a: 200, b: 200});
        expect(t.rooms.view(t.code, t.tokens[0]!).phase).toBe("lobby");
    });

    it("s'arrête après la main quand une mise à jour du site se prépare", async () => {
        const t = setup(["a", "b"], {a: 200, b: 200});
        for (const token of t.tokens) t.rooms.stake(t.code, token, 200);
        await t.rooms.launch(t.code, t.tokens[0]!);
        t.close();
        t.rooms.play(t.code, t.tokens[state(t).turn]!, {type: "fold"});
        t.ring();
        await t.flush();
        expect(t.rooms.view(t.code, t.tokens[0]!).phase).toBe("lobby");
        expect(t.credits.a! + t.credits.b!).toBe(400);
    });
});

const state = (t: ReturnType<typeof setup>) => t.state();

describe("poker avec de faux jetons", () => {
    it("entre deux comptes : personne ne dépense ni ne gagne rien", async () => {
        const t = setup(["a", "b"], {a: 0, b: 30});
        t.rooms.configure(t.code, t.tokens[0]!, {stakes: "jetons"});
        await t.rooms.launch(t.code, t.tokens[0]!);
        t.rooms.play(t.code, t.tokens[t.state().turn]!, {type: "fold"});
        t.rooms.lobby(t.code, t.tokens[0]!);
        await t.flush();
        expect(t.rooms.view(t.code, t.tokens[0]!).phase).toBe("lobby");
        expect(t.credits).toEqual({a: 0, b: 30});
    });

    it("se joue avec un robot, et la minuterie couche un absent", () => {
        const t = setup(["a"], {a: 0});
        const [a] = t.tokens as [string];
        t.rooms.configure(t.code, a, {stakes: "jetons", variant: "holdem"});
        t.rooms.addBot(t.code, a, 3);
        t.rooms.start(t.code, a);
        expect(t.rooms.view(t.code, a).clock).not.toBeNull();
        for (let i = 0; i < 400 && !t.state()?.players[0]!.away; i++) t.ring();
        expect(t.state().players[0]!.away).toBe(true);
        for (let i = 0; i < 20 && t.state().street !== "wait"; i++) t.ring();
        expect(t.state().street).toBe("wait");
        t.rooms.play(t.code, a, {type: "back"});
        expect(t.state().players[0]!.away).toBe(false);
        expect(t.credits).toEqual({a: 0});
    });
});

describe("mise dans les autres jeux", () => {
    // tout le monde accepte la mise de 100, et le chef lance
    async function launch(names: string[], game: RoomGameCode, settings: Record<string, string> = {}) {
        const t = setup(names, Object.fromEntries(names.map(n => [n, 500])), game);
        t.rooms.configure(t.code, t.tokens[0]!, {...settings, bet: "100"});
        for (const token of t.tokens) t.rooms.stake(t.code, token, 100);
        await t.rooms.launch(t.code, t.tokens[0]!);
        const turn = () => (t.rooms.view(t.code, t.tokens[0]!).state as { turn: number }).turn;
        const play = (...moves: unknown[]) => { for (const m of moves) t.rooms.play(t.code, t.tokens[turn()]!, m); };
        const view = () => t.rooms.view(t.code, t.tokens[0]!);
        return {...t, turn, play, view};
    }

    it("le gagnant prend tout, et le résultat dit combien", async () => {
        const t = await launch(["a", "b"], "morpion");
        expect(t.credits).toEqual({a: 400, b: 400});
        expect(t.view().bet).toBe(100);
        t.play(0, 3, 1, 4, 2);
        await t.flush();
        const {result, phase, bet} = t.view();
        expect([phase, bet, result!.bet]).toEqual(["lobby", null, 100]);
        expect(result!.players.map(p => p.credits)).toEqual([100, -100]);
        expect(t.credits[result!.players[0]!.name]).toBe(600);
        expect(t.credits.a! + t.credits.b!).toBe(1000);
        expect(t.stakes.size).toBe(0);
    });

    it("match nul : chacun reprend sa mise", async () => {
        const t = await launch(["a", "b"], "morpion");
        t.play(0, 1, 2, 4, 3, 5, 7, 6, 8);
        await t.flush();
        expect(t.view().result!.players.map(p => p.credits)).toEqual([0, 0]);
        expect(t.credits).toEqual({a: 500, b: 500});
    });

    it("match en plusieurs victoires : la mise se joue à la fin du match", async () => {
        const t = await launch(["a", "b"], "morpion", {match: "2", first: "alterne"});
        const winner = t.turn();
        t.play(0, 3, 1, 4, 2);
        await t.flush();
        expect(t.credits).toEqual({a: 400, b: 400});
        t.ring();
        expect(t.view().series!.tally[winner]).toBe(1);
        if (t.turn() === winner) t.play(0, 3, 1, 4, 2);
        else t.play(0, 3, 1, 4, 8, 5);
        await t.flush();
        expect(t.credits[["a", "b"][winner]!]).toBe(600);
        expect(t.credits.a! + t.credits.b!).toBe(1000);
    });

    it("quitter à deux : la mise est perdue, l'autre gagne", async () => {
        const t = await launch(["a", "b"], "morpion");
        t.play(0);
        t.rooms.leave(t.code, t.tokens[1]!);
        await t.flush();
        expect(t.credits).toEqual({a: 600, b: 400});
        expect(t.view()).toMatchObject({phase: "lobby", result: {forfeit: "b"}});
    });

    it.each(["morpion", "ultime", "quatre", "yams", "chromo", "billard", "foot"] as const)("%s : lancer, regarder et quitter à deux", async game => {
        const t = await launch(["a", "b"], game);
        t.rooms.leave(t.code, t.tokens[0]!);
        const v = t.rooms.view(t.code, t.tokens[1]!);
        expect(v).toMatchObject({phase: "lobby", result: {forfeit: "a", bet: 100}});
        await t.flush();
        expect(t.credits).toEqual({a: 400, b: 600});
    });

    it("quitter à plusieurs : un robot finit pour lui, sans pouvoir gagner le pot", async () => {
        const t = await launch(["a", "b", "c"], "chromo");
        t.rooms.leave(t.code, t.tokens[2]!);
        expect(t.view()).toMatchObject({phase: "playing", gone: [{name: "c"}]});
        // personne ne joue : la minuterie et le robot finissent la partie
        for (let i = 0; i < 3000 && t.view().phase === "playing"; i++) t.ring();
        await t.flush();
        const {result} = t.view();
        expect(result!.players.at(-1)).toMatchObject({name: "c", rank: 3, credits: -100});
        expect(result!.players[0]!.rank).toBe(1);
        expect(t.credits.c).toBe(400);
        expect(t.credits.a! + t.credits.b!).toBe(1100);
        expect(t.stakes.size).toBe(0);
    });

    it("le chef ne peut pas annuler, et un coup trop long est joué par un robot", async () => {
        const t = await launch(["a", "b"], "morpion");
        expect(() => t.rooms.lobby(t.code, t.tokens[0]!)).toThrow(/crédits sont en jeu/);
        const before = t.turn();
        expect(t.view().clock!.ms).toBe(90_000);
        t.ring();
        expect(t.turn()).toBe(1 - before);
        // salon fermé : personne ne perd rien
        t.rooms.adminClose(t.code);
        await t.flush();
        expect(t.credits).toEqual({a: 500, b: 500});
    });

    it("sans mise, rien ne change : partir arrête la partie sans gagnant", () => {
        const t = setup(["a", "b"], {a: 0, b: 0}, "morpion");
        t.rooms.start(t.code, t.tokens[0]!);
        expect(t.rooms.view(t.code, t.tokens[0]!)).toMatchObject({clock: null, bet: null});
        t.rooms.leave(t.code, t.tokens[1]!);
        expect(t.rooms.view(t.code, t.tokens[0]!)).toMatchObject({phase: "lobby", result: null});
    });
});

describe("partage du pot", () => {
    it("trois ex æquo sur quatre : rien ne se perd", () => {
        expect(splitPot(50, [1, 1, 1, 4])).toEqual([67, 67, 66, 0]);
        expect(splitPot(100, [1, 1, 3])).toEqual([150, 150, 0]);
    });
});

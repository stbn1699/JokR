import {describe, expect, it, vi} from "vitest";
import {ANSWER_GRACE_MS, BREAK_MS, createQuizzRooms, INTRO_MS, ONLINE_MS, type RoomQuestion, ROOM_REVEAL_MS} from "./quizzRooms.js";
import {QUESTION_MS, READ_MS} from "../utils/quizzDuel.js";

const question = (i: number): RoomQuestion => ({question: `Q${i}`, answers: ["a", "b", "c", "d"], correct: 1, topic: "marvel", key: `q:${i}`, category: "cinema"});
const who = (n: string) => ({userId: `u-${n}`, name: n, avatar: null, level: 1});

// banque en mémoire : comptes et mises posées, comme pokerBank
function fakeBank(credits: Record<string, number>) {
    const rows = new Map<string, number>();
    return {
        credits,
        open: async (table: string, users: string[], cave: number) => {
            const broke = users.filter(u => (credits[u] ?? 0) < cave);
            if (broke.length > 0) return {ok: false as const, broke};
            for (const u of users) {
                credits[u]! -= cave;
                rows.set(`${table}/${u}`, cave);
            }
            return {ok: true as const};
        },
        save: async () => undefined,
        pay: async (table: string, u: string, stack: number) => {
            if (rows.delete(`${table}/${u}`)) credits[u]! += stack;
        },
    };
}
const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
};

function setup(options: { bank?: ReturnType<typeof fakeBank>; closing?: () => boolean } = {}) {
    let t = 1_000_000;
    let timers: { at: number; fn: () => void }[] = [];
    const save = vi.fn(async () => undefined);
    const rooms = createQuizzRooms({
        ...options,
        draw: async (_themes, count) => Array.from({length: count}, (_, i) => question(i)),
        save, key: themes => themes.join(","),
        now: () => t,
        schedule: (fn, ms) => void timers.push({at: t + ms, fn}),
    });
    // avance l'horloge en déclenchant les minuteurs échus, dans l'ordre
    const advance = (ms: number) => {
        const end = t + ms;
        for (;;) {
            timers.sort((a, b) => a.at - b.at);
            const next = timers[0];
            if (!next || next.at > end) break;
            timers = timers.slice(1);
            t = next.at;
            next.fn();
        }
        t = end;
    };
    return {rooms, advance, save};
}

describe("salons multi du quizz", () => {
    it("crée, rejoint, garde l'admin et passe la main", () => {
        const {rooms} = setup();
        const {code} = rooms.create(who("lea"), ["marvel"]);
        rooms.join(code, who("max"));
        const v = rooms.view(code, "u-max");
        expect(v.members.map(m => m.name)).toEqual(["lea", "max"]);
        expect(v.adminId).toBe(v.members[0]!.id);
        rooms.leave(code, "u-lea");
        const after = rooms.view(code, "u-max");
        expect(after.adminId).toBe(after.me);
        rooms.leave(code, "u-max");
        expect(rooms.size()).toBe(0);
    });

    it("propositions : seul l'admin décide", () => {
        const {rooms} = setup();
        const {code} = rooms.create(who("lea"), ["marvel"]);
        rooms.join(code, who("max"));
        rooms.propose(code, "u-max", "add", "disney");
        rooms.propose(code, "u-max", "remove", "marvel");
        const [add, remove] = rooms.view(code, "u-lea").proposals;
        expect(() => rooms.decide(code, "u-max", add!.id, true)).toThrow(/admin/);
        rooms.decide(code, "u-lea", add!.id, true);
        rooms.decide(code, "u-lea", remove!.id, false);
        const v = rooms.view(code, "u-lea");
        expect(v.themes).toEqual(["marvel", "disney"]);
        expect(v.proposals).toEqual([]);
        expect(() => rooms.setThemes(code, "u-max", [])).toThrow(/admin/);
        rooms.setThemes(code, "u-lea", ["disney"]);
        expect(rooms.view(code, "u-max").themes).toEqual(["disney"]);
    });

    it("joue une partie pour tous, cache la bonne réponse, puis revient au hub", async () => {
        const {rooms, advance, save} = setup();
        const {code} = rooms.create(who("lea"), ["marvel"]);
        rooms.join(code, who("max"));
        rooms.setRounds(code, "u-lea", 5);
        expect(() => rooms.setRounds(code, "u-lea", 6)).toThrow();
        await rooms.start(code, "u-lea");
        expect(rooms.view(code, "u-max").game?.stage).toBe("intro");
        advance(INTRO_MS);
        expect(rooms.view(code, "u-max").game?.question?.answers).toEqual([]);
        advance(READ_MS);
        let v = rooms.view(code, "u-max");
        expect(v.game?.stage).toBe("answer");
        expect(v.game?.question?.correct).toBeNull();
        advance(1_000);
        rooms.answer(code, "u-lea", 0, 1, 1_000);
        expect(rooms.view(code, "u-lea").game?.answered).toHaveLength(1);
        rooms.answer(code, "u-max", 0, 2, 1_000);
        // tout le monde a répondu : révélation tout de suite
        v = rooms.view(code, "u-max");
        expect(v.game?.stage).toBe("reveal");
        expect(v.game?.question?.correct).toBe(1);
        expect(v.game?.scores[v.adminId]).toBe(18);
        // personne ne répond plus : les questions passent au bout du chrono
        for (let r = 1; r < 5; r++) {
            advance(ROOM_REVEAL_MS + READ_MS + 500);
            rooms.answer(code, "u-lea", r, 1, 500);
            advance(QUESTION_MS + ANSWER_GRACE_MS);
        }
        advance(ROOM_REVEAL_MS);
        v = rooms.view(code, "u-lea");
        expect(v.phase).toBe("hub");
        expect(v.lastResult?.ranking[0]?.name).toBe("lea");
        expect(v.members.find(m => m.name === "lea")?.wins).toBe(1);
        expect(save).toHaveBeenCalledOnce();
    });

    it("refuse une réponse en retard, et mesure le temps côté serveur", async () => {
        const {rooms, advance} = setup();
        const {code} = rooms.create(who("lea"), ["marvel"]);
        rooms.join(code, who("max"));
        await rooms.start(code, "u-lea");
        advance(INTRO_MS + READ_MS + 4_000);
        // annonce 100 ms alors que 4 s se sont écoulées : le temps du serveur est retenu
        rooms.answer(code, "u-lea", 0, 1, 100);
        expect(() => rooms.answer(code, "u-max", 1, 1, 0)).toThrow(/Trop tard/);
        rooms.answer(code, "u-max", 0, 1, 3_900);
        const v = rooms.view(code, "u-lea");
        const lea = v.members.find(m => m.name === "lea")!.id;
        const max = v.members.find(m => m.name === "max")!.id;
        expect(v.game?.picks?.[lea]?.points).toBe(12);
        expect(v.game?.picks?.[max]?.points).toBe(14);
    });

    it("n'attend pas les joueurs hors ligne", async () => {
        const {rooms, advance} = setup();
        const {code} = rooms.create(who("lea"), ["marvel"]);
        rooms.join(code, who("max"));
        await rooms.start(code, "u-lea");
        advance(INTRO_MS + READ_MS);
        // max ne donne plus de nouvelles
        for (let i = 0; i < 4; i++) {
            advance(ONLINE_MS / 3);
            rooms.view(code, "u-lea");
        }
        rooms.sweep();
        // la question a fini au chrono ; à la suivante, lea répond seule et la révélation est immédiate
        advance(1);
        const v = rooms.view(code, "u-lea");
        expect(v.members.find(m => m.name === "max")?.online).toBe(false);
    });

    it("invitations : visibles jusqu'à l'entrée dans le salon", () => {
        const {rooms} = setup();
        const {code} = rooms.create(who("lea"), []);
        rooms.invite(code, "u-lea", "u-max");
        expect(rooms.mine("u-max").invites.map(i => i.code)).toEqual([code]);
        rooms.join(code, who("max"));
        expect(rooms.mine("u-max").invites).toEqual([]);
        expect(rooms.mine("u-max").rooms.map(r => r.code)).toEqual([code]);
    });

    // une partie entière : `right` répond juste, `wrong` faux ; s'arrête à la fin de la dernière révélation
    function playGame({rooms, advance}: ReturnType<typeof setup>, code: string, right: string[], wrong: string[]) {
        advance(INTRO_MS);
        for (let r = 0; r < 5; r++) {
            advance(READ_MS);
            for (const u of right) rooms.answer(code, u, r, 1, 0);
            for (const u of wrong) rooms.answer(code, u, r, 0, 0);
            advance(QUESTION_MS + ANSWER_GRACE_MS + ROOM_REVEAL_MS - (right.length + wrong.length > 0 ? QUESTION_MS + ANSWER_GRACE_MS : 0));
        }
    }

    async function betting(target = 1, options: { closing?: () => boolean } = {}) {
        const bank = fakeBank({"u-lea": 500, "u-max": 500, "u-zoe": 500});
        const s = setup({bank, ...options});
        const {code} = s.rooms.create(who("lea"), ["marvel"]);
        for (const n of ["max", "zoe"]) s.rooms.join(code, who(n));
        s.rooms.setRounds(code, "u-lea", 5);
        s.rooms.setTarget(code, "u-lea", target);
        s.rooms.setBet(code, "u-lea", 100);
        const accept = (...names: string[]) => names.forEach(n => s.rooms.stake(code, `u-${n}`, 100));
        return {...s, s, code, bank, accept};
    }

    it("mise : il faut l'accepter, les autres regardent, le gagnant prend tout", async () => {
        const {s, rooms, code, bank, accept} = await betting();
        accept("lea");
        await expect(rooms.start(code, "u-lea")).rejects.toThrow(/2 joueurs/);
        expect(() => rooms.stake(code, "u-max", 50)).toThrow(/changer/);
        accept("max");
        await rooms.start(code, "u-lea");
        expect(bank.credits).toEqual({"u-lea": 400, "u-max": 400, "u-zoe": 500});
        expect(rooms.view(code, "u-zoe").game).toMatchObject({mine: undefined, pot: 200});
        playGame(s, code, ["u-max"], ["u-lea"]);
        await flush();
        expect(bank.credits).toEqual({"u-lea": 400, "u-max": 600, "u-zoe": 500});
        const v = rooms.view(code, "u-lea");
        expect(v.lastResult?.ranking.map(r => [r.name, r.credits])).toEqual([["max", 100], ["lea", -100]]);
        // à accepter de nouveau pour la partie suivante
        expect(v.members.some(m => m.staked)).toBe(false);
    });

    it("mise : égalité partagée, et personne ne perd si personne ne marque", async () => {
        const {s, rooms, code, bank, accept} = await betting();
        accept("lea", "max", "zoe");
        await rooms.start(code, "u-lea");
        playGame(s, code, ["u-max", "u-lea"], ["u-zoe"]);
        await flush();
        expect(bank.credits).toEqual({"u-lea": 550, "u-max": 550, "u-zoe": 400});
        accept("lea", "max");
        await rooms.start(code, "u-lea");
        playGame(s, code, [], ["u-max", "u-lea"]);
        await flush();
        expect(bank.credits).toEqual({"u-lea": 550, "u-max": 550, "u-zoe": 400});
        expect(rooms.view(code, "u-lea").lastResult?.winners).toEqual([]);
    });

    it("mise : changer un réglage ou un thème la fait accepter de nouveau", async () => {
        const {rooms, code, accept} = await betting();
        const none = () => expect(rooms.view(code, "u-lea").members.some(m => m.staked)).toBe(false);
        for (const change of [() => rooms.setThemes(code, "u-lea", ["disney"]), () => rooms.setRounds(code, "u-lea", 7),
            () => rooms.setTarget(code, "u-lea", 2), () => rooms.setBet(code, "u-lea", 100)]) {
            accept("lea", "max");
            change();
            none();
        }
        expect(() => rooms.setBet(code, "u-lea", 1000)).toThrow(/invalide/);
        expect(() => rooms.setTarget(code, "u-max", 2)).toThrow(/admin/);
    });

    it("mise : pas assez de crédits, ou départ pendant le lancement, rien n'est perdu", async () => {
        const {rooms, code, bank, accept} = await betting();
        bank.credits["u-max"] = 20;
        accept("lea", "max");
        await expect(rooms.start(code, "u-lea")).rejects.toThrow(/Pas assez de crédits pour jouer : max/);
        expect(bank.credits["u-lea"]).toBe(500);
        expect(rooms.view(code, "u-lea").phase).toBe("hub");
        accept("zoe");
        const open = bank.open;
        bank.open = async (...args) => {
            const r = await open(...args);
            rooms.leave(code, "u-zoe");
            return r;
        };
        await expect(rooms.start(code, "u-lea")).rejects.toThrow(/relance/);
        await flush();
        expect(bank.credits).toEqual({"u-lea": 500, "u-max": 20, "u-zoe": 500});
    });

    it("mise : partir fait perdre, le dernier gagne, et on n'exclut pas un joueur qui a misé", async () => {
        const {rooms, code, bank, accept} = await betting(3);
        accept("lea", "max", "zoe");
        await rooms.start(code, "u-lea");
        const max = rooms.view(code, "u-max").me;
        expect(() => rooms.kick(code, "u-lea", max)).toThrow(/misé/);
        rooms.leave(code, "u-lea");
        expect(rooms.view(code, "u-max").phase).toBe("playing");
        rooms.leave(code, "u-zoe");
        await flush();
        expect(bank.credits).toEqual({"u-lea": 400, "u-max": 700, "u-zoe": 400});
        expect(rooms.view(code, "u-max").lastResult).toMatchObject({forfeit: true, winners: [max]});
    });

    it("match : les parties s'enchaînent jusqu'au nombre de victoires, le pot est payé à la fin", async () => {
        const {s, rooms, advance, code, bank, accept, save} = await betting(2);
        accept("lea", "max");
        await rooms.start(code, "u-lea");
        for (const winner of ["lea", "max", "lea"]) {
            const loser = winner === "lea" ? "max" : "lea";
            playGame(s, code, [`u-${winner}`], [`u-${loser}`]);
            if (rooms.view(code, "u-lea").phase === "hub") break;
            expect(rooms.view(code, "u-lea").game).toMatchObject({stage: "break", question: null});
            expect(bank.credits["u-lea"]).toBe(400);
            advance(BREAK_MS);
            await flush();
        }
        await flush();
        const v = rooms.view(code, "u-lea");
        expect(v.phase).toBe("hub");
        expect(v.gameNo).toBe(1);
        expect(v.lastResult?.ranking.map(r => [r.name, r.wins, r.credits])).toEqual([["lea", 2, 100], ["max", 1, -100]]);
        expect(v.members.find(m => m.name === "lea")?.wins).toBe(1);
        expect(bank.credits).toEqual({"u-lea": 600, "u-max": 400, "u-zoe": 500});
        expect(save).toHaveBeenCalledTimes(3);
    });

    it("mise à jour du site : le match s'arrête après la partie, mises rendues", async () => {
        let closing = false;
        const {s, rooms, code, bank, accept} = await betting(3, {closing: () => closing});
        accept("lea", "max");
        await rooms.start(code, "u-lea");
        closing = true;
        playGame(s, code, ["u-lea"], ["u-max"]);
        await flush();
        expect(rooms.view(code, "u-lea")).toMatchObject({phase: "hub", lastResult: {refunded: true, winners: []}});
        expect(bank.credits).toEqual({"u-lea": 500, "u-max": 500, "u-zoe": 500});
    });
});

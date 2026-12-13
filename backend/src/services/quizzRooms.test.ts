import {describe, expect, it, vi} from "vitest";
import {ANSWER_GRACE_MS, createQuizzRooms, INTRO_MS, ONLINE_MS, type RoomQuestion, ROOM_REVEAL_MS} from "./quizzRooms.js";
import {QUESTION_MS, READ_MS} from "../utils/quizzDuel.js";

const question = (i: number): RoomQuestion => ({question: `Q${i}`, answers: ["a", "b", "c", "d"], correct: 1, topic: "marvel", key: `q:${i}`, category: "cinema"});
const who = (n: string) => ({userId: `u-${n}`, name: n, avatar: null, level: 1});

function setup() {
    let t = 1_000_000;
    let timers: { at: number; fn: () => void }[] = [];
    const save = vi.fn(async () => undefined);
    const rooms = createQuizzRooms({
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
});

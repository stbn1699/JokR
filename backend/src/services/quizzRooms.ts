import {randomBytes, randomInt} from "node:crypto";
import {type Answer, pointsFor, QUESTION_MS, READ_MS} from "../utils/quizzDuel.js";
import type {AttackQuestion} from "../utils/quizzAttack.js";
import {
    type Proposal, type RankingEntry, type RoomPhase, type RoomResult, ROOM_ROUNDS, type RoomGameView, type RoomInvite, type RoomRounds, type RoomSummary, type RoomView, type Stage,
} from "../utils/quizzRoom.js";

export {ROOM_ROUNDS};
export type {RoomInvite, RoomSummary, RoomView};

/*
 * Salons multi du Quizz (/quizz/salon/<code>), gardés en mémoire comme ceux de l'onglet Multijoueur
 * (services/rooms.ts) : un redémarrage du serveur les ferme.
 * - Joueurs connectés seulement, sans nombre maximum (garde-fou : MAX_MEMBERS). Un salon a un code de 5 caractères
 *   et un admin : celui qui l'a créé, puis le membre le plus ancien s'il s'en va.
 * - Hub (phase « hub ») : on y reste entre les parties. L'admin choisit les thèmes et le nombre de questions ; les
 *   autres proposent d'ajouter ou d'enlever un thème, l'admin accepte ou refuse. L'admin invite ses amis comme
 *   tout le monde (notification « quizz_room »), et lance la partie.
 * - Partie (phase « playing ») : le serveur tire les questions dans les thèmes du salon et mène le rythme pour tous :
 *   intro (INTRO_MS), puis pour chaque question lecture (READ_MS), réponses (QUESTION_MS ; fini plus tôt quand tous
 *   les joueurs en ligne ont répondu), révélation (ROOM_REVEAL_MS). Mêmes points que les duels (utils/quizzDuel.ts),
 *   dernière question double. La bonne réponse n'est envoyée aux joueurs qu'à la révélation.
 *   Le temps de réponse est mesuré par le serveur ; celui annoncé par le joueur est retenu s'il est un peu plus court
 *   (latence du réseau, au plus LATENCY_MS de moins).
 *   Qui arrive en pleine partie la regarde et joue la suivante. Un joueur qui s'en va est retiré de la partie.
 * - Fin : retour au hub avec le classement (`lastResult`) ; le ou les premiers gagnent une victoire dans le salon.
 *   La partie est enregistrée pour chaque joueur (statistiques, flamme, récompense : `save`).
 * - Chaque changement augmente `version` : les clients attendent la suivante (GET en attente longue, `wait`).
 * - Fermé après IDLE_MS sans activité, ou EMPTY_MS sans aucun membre en ligne, ou quand le dernier membre s'en va.
 */

export const INTRO_MS = 3_000;
export const ROOM_REVEAL_MS = 3_500;
// marge de réseau après la fin du chrono : une réponse partie à temps est encore prise
export const ANSWER_GRACE_MS = 800;
export const LATENCY_MS = 1_500;
export const IDLE_MS = 2 * 60 * 60 * 1000;
export const EMPTY_MS = 15 * 60 * 1000;
export const ONLINE_MS = 30_000;
export const WAIT_MS = 25_000;
export const MAX_MEMBERS = 100;
export const MAX_ROOMS = 2_000;
export const MAX_PROPOSALS = 30;
const INVITES_MAX = 20;
const INVITE_MS = 2 * 60 * 60 * 1000;

const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;

export type RoomQuestion = AttackQuestion & { category: string };

export type Identity = { userId: string; name: string; avatar: string | null; level: number };

type Member = Identity & { id: string; joinedAt: number; lastSeen: number; online: boolean; wins: number };

type Game = {
    questions: RoomQuestion[];
    // thèmes du salon au lancement
    themes: string[];
    round: number;
    stage: Stage;
    stageStart: number;
    stageEnd: number;
    // identifiants des membres qui jouent (ceux du hub au lancement)
    players: string[];
    answers: Map<string, (Answer | undefined)[]>;
    // numéro de l'étape, pour ignorer les minuteurs d'une étape passée
    seq: number;
};

type Room = {
    code: string;
    version: number;
    createdAt: number;
    updatedAt: number;
    adminId: string;
    members: Member[];
    themes: string[];
    rounds: RoomRounds;
    proposals: Proposal[];
    phase: RoomPhase;
    game: Game | null;
    gameNo: number;
    lastResult: RoomResult | null;
};

export class RoomError extends Error {
    constructor(message: string, readonly status = 400) {
        super(message);
    }
}

export const cleanCode = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const code = value.trim().toUpperCase();
    return code.length === CODE_LENGTH && [...code].every(c => CODE_LETTERS.includes(c)) ? code : null;
};

export type Schedule = (fn: () => void, ms: number) => void;
const defaultSchedule: Schedule = (fn, ms) => void setTimeout(fn, ms).unref();

export type RoomDeps = {
    // `count` questions tirées au hasard dans ces thèmes
    draw: (topicIds: string[], count: number) => Promise<RoomQuestion[]>;
    // partie finie : enregistrée pour chaque joueur
    save: (key: string, questions: RoomQuestion[], players: { userId: string; answers: Answer[] }[]) => Promise<void>;
    // clé des statistiques d'une liste de thèmes (attackKey)
    key: (themes: string[]) => string;
    now?: () => number;
    schedule?: Schedule;
};

const TIMEOUT: Answer = {index: null, ms: QUESTION_MS};

export function createQuizzRooms(deps: RoomDeps) {
    const now = deps.now ?? Date.now;
    const schedule = deps.schedule ?? defaultSchedule;
    const rooms = new Map<string, Room>();
    const waiters = new Map<string, Set<() => void>>();
    // invitations reçues, par joueur
    const invites = new Map<string, { code: string; from: Identity; at: number }[]>();

    function touch(room: Room) {
        room.version++;
        room.updatedAt = now();
        const list = waiters.get(room.code);
        if (!list) return;
        waiters.delete(room.code);
        for (const wake of list) wake();
    }

    function newCode(): string {
        for (;;) {
            const code = Array.from({length: CODE_LENGTH}, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
            if (!rooms.has(code)) return code;
        }
    }

    function find(code: string): Room {
        const room = rooms.get(code);
        if (!room) throw new RoomError("Ce salon n'existe pas ou a été fermé", 404);
        return room;
    }

    function member(room: Room, userId: string): Member {
        const m = room.members.find(x => x.userId === userId);
        if (!m) throw new RoomError("Tu n'es pas dans ce salon", 403);
        return m;
    }

    function admin(room: Room, userId: string): Member {
        const m = member(room, userId);
        if (m.id !== room.adminId) throw new RoomError("Seul l'admin du salon peut faire ça", 403);
        return m;
    }

    function seen(m: Member) {
        m.lastSeen = now();
        if (!m.online) m.online = true;
    }

    function close(room: Room) {
        rooms.delete(room.code);
        const list = waiters.get(room.code);
        waiters.delete(room.code);
        for (const wake of list ?? []) wake();
    }

    // propositions devenues inutiles (thème déjà ajouté, ou déjà enlevé) retirées
    function prune(room: Room) {
        room.proposals = room.proposals.filter(p => (p.action === "add") !== room.themes.includes(p.topicId)
            && room.members.some(m => m.id === p.by));
    }

    // ---------- Partie

    const answersOf = (game: Game, id: string) => game.answers.get(id) ?? [];

    function scoreOf(game: Game, id: string, upTo: number): number {
        const list = answersOf(game, id);
        let total = 0;
        for (let r = 0; r < upTo; r++) total += pointsFor(list[r] ?? TIMEOUT, game.questions[r]!, r, game.questions.length);
        return total;
    }

    function setStage(room: Room, stage: Stage, ms: number) {
        const game = room.game!;
        game.stage = stage;
        game.stageStart = now();
        game.stageEnd = game.stageStart + ms;
        const seq = ++game.seq;
        touch(room);
        schedule(() => {
            if (rooms.get(room.code) !== room || room.game !== game || game.seq !== seq) return;
            next(room);
        }, ms + (stage === "answer" ? ANSWER_GRACE_MS : 0));
    }

    // étape suivante de la partie
    function next(room: Room) {
        const game = room.game!;
        if (game.stage === "intro") return setStage(room, "read", READ_MS);
        if (game.stage === "read") return setStage(room, "answer", QUESTION_MS);
        if (game.stage === "answer") {
            // ceux qui n'ont pas répondu : temps écoulé
            for (const id of game.players) {
                const list = answersOf(game, id);
                list[game.round] ??= TIMEOUT;
                game.answers.set(id, list);
            }
            return setStage(room, "reveal", ROOM_REVEAL_MS);
        }
        if (game.round + 1 < game.questions.length) {
            game.round++;
            return setStage(room, "read", READ_MS);
        }
        finish(room);
    }

    // Tous les joueurs en ligne ont répondu : révélation sans attendre la fin du chrono
    function maybeAllAnswered(room: Room) {
        const game = room.game!;
        if (game.stage !== "answer") return;
        const waiting = game.players.some(id => {
            const m = room.members.find(x => x.id === id);
            return m?.online && answersOf(game, id)[game.round] === undefined;
        });
        if (!waiting) next(room);
    }

    function ranking(room: Room, game: Game): RankingEntry[] {
        const n = game.questions.length;
        return game.players
            .map(id => {
                const m = room.members.find(x => x.id === id);
                const list = answersOf(game, id);
                return {
                    id, name: m?.name ?? "?", avatar: m?.avatar ?? null, score: scoreOf(game, id, n),
                    correct: game.questions.filter((q, r) => list[r]?.index === q.correct).length,
                };
            })
            .sort((a, b) => b.score - a.score || b.correct - a.correct);
    }

    function finish(room: Room) {
        const game = room.game!;
        const list = ranking(room, game);
        const top = list[0]?.score ?? 0;
        if (top > 0) {
            for (const r of list) {
                if (r.score !== top) continue;
                const m = room.members.find(x => x.id === r.id);
                if (m) m.wins++;
            }
        }
        room.gameNo++;
        room.lastResult = {gameNo: room.gameNo, themes: game.themes, ranking: list};
        room.phase = "hub";
        room.game = null;
        touch(room);
        const players = game.players.flatMap(id => {
            const m = room.members.find(x => x.id === id);
            const answers = answersOf(game, id);
            if (!m || answers.every(a => a === undefined || a.index === null)) return [];
            return [{userId: m.userId, answers: game.questions.map((_, r) => answers[r] ?? TIMEOUT)}];
        });
        if (players.length > 0) {
            deps.save(deps.key(game.themes), game.questions, players)
                .catch(err => console.error(`Salon de quizz ${room.code} : partie non enregistrée`, err));
        }
    }

    function gameView(game: Game, me: Member): RoomGameView {
        const revealed = game.stage === "reveal";
        const done = revealed ? game.round + 1 : game.round;
        const q = game.stage === "intro" ? null : game.questions[game.round]!;
        const playing = game.players.includes(me.id);
        return {
            round: game.round,
            rounds: game.questions.length,
            stage: game.stage,
            stageStart: game.stageStart,
            stageEnd: game.stageEnd,
            question: q && {question: q.question, answers: game.stage === "read" ? [] : q.answers, topic: q.topic,
                correct: revealed ? q.correct : null},
            answered: game.players.filter(id => answersOf(game, id)[game.round] !== undefined && game.stage === "answer"),
            scores: Object.fromEntries(game.players.map(id => [id, scoreOf(game, id, done)])),
            picks: revealed ? Object.fromEntries(game.players.map(id => {
                const a = answersOf(game, id)[game.round] ?? TIMEOUT;
                return [id, {index: a.index, points: pointsFor(a, q!, game.round, game.questions.length)}];
            })) : null,
            mine: playing ? answersOf(game, me.id)[game.round]?.index ?? null : undefined,
        };
    }

    function view(room: Room, me: Member): RoomView {
        return {
            code: room.code,
            version: room.version,
            serverNow: now(),
            me: me.id,
            adminId: room.adminId,
            members: room.members.map(m => ({id: m.id, name: m.name, avatar: m.avatar, level: m.level, online: m.online, wins: m.wins,
                playing: !!room.game?.players.includes(m.id)})),
            themes: room.themes,
            rounds: room.rounds,
            proposals: room.proposals,
            phase: room.phase,
            game: room.game && gameView(room.game, me),
            gameNo: room.gameNo,
            lastResult: room.lastResult,
        };
    }

    function summary(room: Room): RoomSummary {
        return {code: room.code, adminName: room.members.find(m => m.id === room.adminId)?.name ?? "?", members: room.members.length,
            playing: room.phase !== "hub"};
    }

    function newMember(who: Identity): Member {
        const t = now();
        return {...who, id: randomBytes(6).toString("hex"), joinedAt: t, lastSeen: t, online: true, wins: 0};
    }

    function remove(room: Room, m: Member) {
        room.members = room.members.filter(x => x !== m);
        if (room.members.length === 0) return close(room);
        if (room.adminId === m.id) room.adminId = room.members[0]!.id;
        if (room.game) {
            room.game.players = room.game.players.filter(id => id !== m.id);
            if (room.game.players.length === 0) {
                room.game = null;
                room.phase = "hub";
            } else maybeAllAnswered(room);
        }
        prune(room);
        touch(room);
    }

    return {
        create(who: Identity, themes: string[] = []): { code: string } {
            if (rooms.size >= MAX_ROOMS) throw new RoomError("Trop de salons ouverts en ce moment, réessaie plus tard", 503);
            const m = newMember(who);
            const t = now();
            const room: Room = {
                code: newCode(), version: 0, createdAt: t, updatedAt: t, adminId: m.id, members: [m], themes: [...new Set(themes)],
                rounds: 7, proposals: [], phase: "hub", game: null, gameNo: 0, lastResult: null,
            };
            rooms.set(room.code, room);
            return {code: room.code};
        },

        join(code: string, who: Identity): void {
            const room = find(code);
            const known = room.members.find(m => m.userId === who.userId);
            if (known) {
                Object.assign(known, {name: who.name, avatar: who.avatar, level: who.level});
                seen(known);
            } else {
                if (room.members.length >= MAX_MEMBERS) throw new RoomError("Ce salon est plein");
                room.members.push(newMember(who));
            }
            const mine = invites.get(who.userId);
            if (mine) invites.set(who.userId, mine.filter(i => i.code !== code));
            touch(room);
        },

        view(code: string, userId: string): RoomView {
            const room = find(code);
            const m = member(room, userId);
            const wasOnline = m.online;
            seen(m);
            if (!wasOnline) touch(room);
            return view(room, m);
        },

        // Attend une version plus récente que `version` (au plus WAIT_MS) ; `signal` : la requête a été abandonnée
        async wait(code: string, version: number, signal: AbortSignal, timeoutMs = WAIT_MS): Promise<void> {
            const room = find(code);
            if (room.version !== version) return;
            await new Promise<void>(resolve => {
                const list = waiters.get(code) ?? new Set<() => void>();
                waiters.set(code, list);
                const done = () => {
                    clearTimeout(timer);
                    list.delete(done);
                    signal.removeEventListener("abort", done);
                    resolve();
                };
                const timer = setTimeout(done, timeoutMs);
                signal.addEventListener("abort", done);
                list.add(done);
            });
        },

        leave(code: string, userId: string): void {
            const room = find(code);
            remove(room, member(room, userId));
        },

        // Admin : exclure un membre (il peut revenir par le lien)
        kick(code: string, userId: string, memberId: string): void {
            const room = find(code);
            admin(room, userId);
            const target = room.members.find(m => m.id === memberId);
            if (!target || target.id === room.adminId) throw new RoomError("Membre introuvable");
            remove(room, target);
        },

        // Admin : les thèmes du salon (vérifiés par la route)
        setThemes(code: string, userId: string, themes: string[]): void {
            const room = find(code);
            admin(room, userId);
            room.themes = [...new Set(themes)];
            prune(room);
            touch(room);
        },

        setRounds(code: string, userId: string, rounds: unknown): void {
            const room = find(code);
            admin(room, userId);
            if (!(ROOM_ROUNDS as readonly unknown[]).includes(rounds)) throw new RoomError("Nombre de questions invalide");
            room.rounds = rounds as RoomRounds;
            touch(room);
        },

        // Un membre propose d'ajouter ou d'enlever un thème (l'admin, lui, le fait directement)
        propose(code: string, userId: string, action: unknown, topicId: string): void {
            const room = find(code);
            const m = member(room, userId);
            if (action !== "add" && action !== "remove") throw new RoomError("Proposition invalide");
            if ((action === "add") === room.themes.includes(topicId)) {
                throw new RoomError(action === "add" ? "Ce thème est déjà dans le salon" : "Ce thème n'est pas dans le salon");
            }
            if (room.proposals.some(p => p.action === action && p.topicId === topicId)) return;
            if (room.proposals.length >= MAX_PROPOSALS) throw new RoomError("Trop de propositions en attente");
            room.proposals.push({id: randomBytes(4).toString("hex"), by: m.id, action, topicId});
            touch(room);
        },

        // Admin : accepte ou refuse une proposition
        decide(code: string, userId: string, proposalId: string, accept: boolean): void {
            const room = find(code);
            admin(room, userId);
            const p = room.proposals.find(x => x.id === proposalId);
            if (!p) throw new RoomError("Proposition introuvable", 404);
            room.proposals = room.proposals.filter(x => x !== p);
            if (accept) room.themes = p.action === "add" ? [...room.themes, p.topicId] : room.themes.filter(t => t !== p.topicId);
            prune(room);
            touch(room);
        },

        // Admin : lance la partie (questions tirées dans les thèmes du salon)
        async start(code: string, userId: string): Promise<void> {
            const room = find(code);
            admin(room, userId);
            if (room.phase !== "hub") throw new RoomError("Une partie est déjà en cours");
            if (room.themes.length === 0) throw new RoomError("Choisis au moins un thème");
            room.phase = "starting";
            touch(room);
            let questions: RoomQuestion[];
            try {
                questions = await deps.draw(room.themes, room.rounds);
            } catch (err) {
                room.phase = "hub";
                touch(room);
                throw err;
            }
            if (rooms.get(code) !== room) return;
            if (questions.length === 0) {
                room.phase = "hub";
                touch(room);
                throw new RoomError("Pas encore de questions sur ces thèmes");
            }
            const players = room.members.filter(m => m.online).map(m => m.id);
            room.phase = "playing";
            room.proposals = [];
            room.game = {questions, themes: [...room.themes], round: 0, stage: "intro", stageStart: 0, stageEnd: 0, players, answers: new Map(), seq: 0};
            setStage(room, "intro", INTRO_MS);
        },

        // Réponse d'un joueur à la question en cours ; `ms` : le temps vu par le joueur
        answer(code: string, userId: string, round: unknown, index: unknown, ms: unknown): void {
            const room = find(code);
            const m = member(room, userId);
            seen(m);
            const game = room.game;
            if (!game || !game.players.includes(m.id)) throw new RoomError("Tu ne joues pas cette partie");
            if (round !== game.round || game.stage !== "answer") throw new RoomError("Trop tard pour cette question", 409);
            if (!Number.isInteger(index) || (index as number) < 0 || (index as number) > 3) throw new RoomError("Réponse invalide");
            const list = answersOf(game, m.id);
            if (list[game.round] !== undefined) return;
            const measured = Math.min(QUESTION_MS, now() - game.stageStart);
            const told = Number.isInteger(ms) ? ms as number : measured;
            const taken = told <= measured && told >= measured - LATENCY_MS ? told : measured;
            list[game.round] = {index: index as number, ms: Math.max(0, Math.min(QUESTION_MS, taken))};
            game.answers.set(m.id, list);
            touch(room);
            maybeAllAnswered(room);
        },

        // Invitation d'un ami (vérifiée par la route) : gardée jusqu'à ce qu'il entre, ou INVITE_MS
        invite(code: string, userId: string, friendId: string): RoomSummary {
            const room = find(code);
            const from = member(room, userId);
            if (room.members.some(x => x.userId === friendId)) throw new RoomError("Déjà dans le salon");
            const list = (invites.get(friendId) ?? []).filter(i => i.code !== code && now() - i.at < INVITE_MS);
            list.unshift({code, from: {userId: from.userId, name: from.name, avatar: from.avatar, level: from.level}, at: now()});
            invites.set(friendId, list.slice(0, INVITES_MAX));
            return summary(room);
        },

        // Salons dont le joueur est membre, et invitations reçues encore valables
        mine(userId: string): { rooms: RoomSummary[]; invites: RoomInvite[] } {
            const t = now();
            const mineRooms = [...rooms.values()].filter(r => r.members.some(m => m.userId === userId)).map(summary);
            const list = (invites.get(userId) ?? []).filter(i => rooms.has(i.code) && t - i.at < INVITE_MS);
            invites.set(userId, list);
            return {
                rooms: mineRooms,
                invites: list.filter(i => !mineRooms.some(r => r.code === i.code)).map(i => ({
                    ...summary(rooms.get(i.code)!), from: {name: i.from.name, avatar: i.from.avatar, level: i.from.level}, at: i.at,
                })),
            };
        },

        // Toutes les quelques secondes : présence et fermeture des salons abandonnés
        sweep(): void {
            const t = now();
            for (const room of rooms.values()) {
                const lastSeen = Math.max(...room.members.map(m => m.lastSeen));
                if (t - room.updatedAt > IDLE_MS || t - lastSeen > EMPTY_MS) {
                    close(room);
                    continue;
                }
                let changed = false;
                for (const m of room.members) {
                    const online = t - m.lastSeen < ONLINE_MS;
                    if (online !== m.online) {
                        m.online = online;
                        changed = true;
                    }
                }
                if (changed) {
                    touch(room);
                    if (room.game) maybeAllAnswered(room);
                }
            }
        },

        // tests
        size: () => rooms.size,
    };
}

export type QuizzRooms = ReturnType<typeof createQuizzRooms>;

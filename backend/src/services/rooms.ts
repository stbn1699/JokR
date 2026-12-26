import {randomBytes, randomInt, randomUUID} from "node:crypto";
import {morpionOver, morpionPlay, morpionStart, type MorpionState} from "../utils/morpion.js";
import {ultimeOver, ultimePlay, ultimeStart, type UltimeState} from "../utils/morpionUltime.js";
import {quatreOver, quatrePlay, quatreStart, type QuatreState} from "../utils/quatreEnLigne.js";
import {billardOver, billardPlay, billardStart, type BillardState} from "../utils/billard.js";
import {shotDuration} from "../utils/billardPhysics.js";
import {
    CHROMO_MAX_PLAYERS, CHROMO_MIN_PLAYERS, chromoPause, chromoPlay, chromoPoints, chromoRanks, chromoStart, type ChromoState, chromoView,
} from "../utils/chromo.js";
import {BOTS} from "../utils/bots/index.js";
import {BOT_NAMES} from "../utils/bots/levels.js";
import {yamsPlay, yamsRanks, yamsRules, yamsSeatTotal, yamsStart, type YamsState} from "../utils/yams.js";
import type {StyleKind} from "../utils/gameStyles.js";
import {SHAKE_MS, throwDuration} from "../utils/yamsDice.js";
import {cleanSettings, type Settings, type SettingsOf} from "../utils/gameSettings.js";
import {simulateThrow} from "../utils/yamsThrow.js";

// Place de chaque joueur d'un 1 contre 1 fini : [1, 1] match nul, sinon le gagnant premier
const duelRanks = (winner: 0 | 1 | null) => winner === null ? [1, 1] : winner === 0 ? [1, 2] : [2, 1];

/*
 * Salons de l'onglet Multijoueur, gardés en mémoire (un redémarrage du serveur les ferme).
 * - Un salon a un code de 5 caractères (lien /multijoueur/<code>), un chef (celui qui l'a créé, puis le plus ancien
 *   membre s'il s'en va) et un jeu choisi (présélectionné à la création, le chef en change dans le salon d'attente).
 * - Membres : joueurs connectés (leur compte : pseudo et icône) ou invités (un pseudo). Chacun reçoit un jeton secret
 *   qui l'identifie dans ce salon (gardé par le navigateur) ; un joueur connecté retrouve sa place depuis un autre appareil.
 * - Salon d'attente (phase « lobby ») : on se retrouve, le chef choisit le jeu et lance la partie quand il y a assez
 *   de monde. Les places du jeu (`seats`) vont aux premiers arrivés, les autres sont spectateurs ; le chef peut échanger
 *   un joueur et un spectateur. Les spectateurs regardent la partie.
 * - En partie : le chef peut ramener tout le monde au salon d'attente (partie arrêtée, sans résultat). Un joueur qui
 *   s'en va en pleine partie ramène aussi le salon en attente.
 * - Partie finie : le salon revient au salon d'attente avec le résultat (`result` : classement des joueurs). Ceux qui
 *   étaient là voient le podium (ou le vainqueur en 1 contre 1), puis reviennent au salon ; le chef relance quand il veut.
 * - Robots : le chef en ajoute au salon d'attente (niveau 1 à 5, voir utils/bots) ; ce sont des membres comme les autres,
 *   que le serveur fait jouer à leur tour, après un court délai. Un salon sans plus aucun humain est fermé.
 * - Réglages (utils/gameSettings.ts) : le chef choisit la variante et les règles du jeu au salon d'attente ; tout le monde
 *   les voit. Chaque jeu garde les siens quand on en change et qu'on y revient.
 * - Série (`series`) : match en plusieurs victoires, ou course aux points de Chromo. Les parties s'enchaînent toutes
 *   seules après une pause (`between` : la partie finie reste affichée) ; seule la fin de la série donne un résultat.
 * - Chaque changement augmente `version` : les clients attendent la suivante (GET en attente longue, voir `wait`).
 * - Un salon sans activité depuis IDLE_MS, ou vide, est fermé. Il l'est aussi quand plus aucun humain n'y est
 *   connecté depuis EMPTY_MS (onglets fermés sans « Quitter »), pour ne pas garder des salons abandonnés.
 * - Administrateur (fonctions `admin…`) : liste des salons, partie regardée sans être membre (les joueurs ne le voient
 *   pas : ni membre, ni présence), fermer un salon, exclure un membre (il ne peut plus revenir dans ce salon),
 *   ramener le salon au salon d'attente, changer de chef.
 */

export type SeriesUnit = "wins" | "points";

// Jeu à places : règles pures, l'état de la partie est gardé par le salon
type SeatGame<S> = {
    name: string;
    // nombre de joueurs : au moins `minSeats` pour lancer, au plus `maxSeats` (les autres regardent)
    minSeats: number;
    maxSeats: number;
    start: (round: number, players: number, settings: Settings) => S;
    // manche à donner à `start` pour que la place `seat` commence (par défaut : son numéro)
    roundFor?: (seat: number, players: number) => number;
    // parties enchaînées jusqu'à `target` victoires ou points, null : une seule partie ; `gain` : points de chaque place
    // à la fin d'une partie (par défaut : une victoire au gagnant)
    series?: (settings: Settings) => { unit: SeriesUnit; target: number } | null;
    gain?: (state: S) => number[];
    // null : coup refusé
    play: (state: S, seat: number, move: unknown) => S | null;
    // place de chaque joueur une fois la partie finie (1 : premier, ex æquo possibles), null tant qu'elle continue
    ranks: (state: S) => number[] | null;
    // points de chaque joueur, montrés avec le résultat (jeux à score)
    points?: (state: S) => number[] | null;
    // ce que voit la place `seat` (-1 : spectateur) quand le jeu cache des choses (mains des jeux de cartes) ;
    // sans `view`, tout le monde voit tout l'état
    view?: (state: S, seat: number) => unknown;
    // temps d'animation du dernier coup (ms) : un robot attend la fin avant de jouer
    pause?: (state: S) => number;
};

const matchSeries = (settings: Settings) => Number(settings.match) > 1 ? {unit: "wins" as const, target: Number(settings.match)} : null;

export const ROOM_GAMES = {
    morpion: {
        name: "Morpion",
        minSeats: 2,
        maxSeats: 2,
        start: (round: number, _players: number, settings: SettingsOf<"morpion">) => morpionStart(round, settings),
        series: matchSeries,
        play: morpionPlay,
        ranks: (s: MorpionState) => morpionOver(s) ? duelRanks(s.winner) : null,
    },
    ultime: {
        name: "Morpion ultime",
        minSeats: 2,
        maxSeats: 2,
        start: (round: number, _players: number, settings: SettingsOf<"ultime">) => ultimeStart(round, settings),
        series: matchSeries,
        play: ultimePlay,
        ranks: (s: UltimeState) => ultimeOver(s) ? duelRanks(s.winner) : null,
    },
    quatre: {
        name: "Quatre en ligne",
        minSeats: 2,
        maxSeats: 2,
        start: (round: number, _players: number, settings: SettingsOf<"quatre">) => quatreStart(round, settings),
        series: matchSeries,
        points: (s: QuatreState) => s.variant === "recolte" ? s.points : null,
        play: quatrePlay,
        ranks: (s: QuatreState) => quatreOver(s) ? duelRanks(s.winner) : null,
    },
    yams: {
        name: "Yams",
        minSeats: 2,
        maxSeats: 6,
        start: (round: number, players: number, settings: SettingsOf<"yams">) => yamsStart(round, players, yamsRules(settings)),
        play: (s: YamsState, seat: number, move: unknown) => yamsPlay(s, seat, move, max => randomInt(max), DICE_THROWER),
        // les robots attendent que les dés soient arrêtés
        pause: (s: YamsState) => s.lastMove === "roll" && s.throw ? SHAKE_MS + throwDuration(s.throw) : 0,
        ranks: yamsRanks,
        points: (s: YamsState) => s.sheets.map((_, seat) => yamsSeatTotal(s, seat)),
    },
    chromo: {
        name: "Chromo",
        minSeats: CHROMO_MIN_PLAYERS,
        maxSeats: CHROMO_MAX_PLAYERS,
        start: (round: number, players: number, settings: SettingsOf<"chromo">) => chromoStart(round, players, max => randomInt(max), settings),
        // la manche désigne le donneur : celui qui joue juste avant
        roundFor: (seat: number, players: number) => seat + players - 1,
        series: (settings: Settings) => settings.variant === "points" ? {unit: "points" as const, target: Number(settings.target)} : null,
        // course aux points : le gagnant marque tout ce qui reste dans les mains des autres
        gain: (s: ChromoState) => {
            const left = chromoPoints(s).reduce((a, b) => a + b, 0);
            return s.hands.map((_, seat) => seat === s.winner ? left : 0);
        },
        play: (s: ChromoState, seat: number, move: unknown) => chromoPlay(s, seat, move, max => randomInt(max)),
        ranks: chromoRanks,
        points: (s: ChromoState) => s.limit === null ? chromoPoints(s) : null,
        view: chromoView,
        // les robots attendent la fin de la donne, ou que les cartes du dernier coup aient fini de voler
        pause: chromoPause,
    },
    billard: {
        name: "Billard",
        minSeats: 2,
        maxSeats: 2,
        start: (round: number, _players: number, settings: SettingsOf<"billard">) => billardStart(round, max => randomInt(max), settings),
        series: matchSeries,
        play: billardPlay,
        ranks: (s: BillardState) => billardOver(s) ? duelRanks(s.winner) : null,
        pause: (s: BillardState) => s.last ? shotDuration(s.last.steps) : 0,
    },
} as const;

export type RoomGameCode = keyof typeof ROOM_GAMES;
export const isRoomGame = (v: unknown): v is RoomGameCode => typeof v === "string" && v in ROOM_GAMES;

const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;
export const IDLE_MS = 2 * 60 * 60 * 1000;
// plus aucun humain connecté depuis ce délai : le salon est fermé
export const EMPTY_MS = 15 * 60 * 1000;
// sans nouvelles depuis ce délai : affiché hors ligne
export const ONLINE_MS = 30_000;
export const WAIT_MS = 25_000;
const MAX_ROOMS = 5_000;
const MAX_MEMBERS = 12;
export const NAME_MIN = 2;
export const NAME_MAX = 16;

// dice, marks, discs : dés (Yams), signes (morpion) et jetons (quatre en ligne) choisis par le joueur, null ou absent : les classiques
export type Identity = { userId: string; name: string; avatar: string | null; dice?: string | null; marks?: string | null; discs?: string | null } | { userId: null; name: string };

type Member = {
    id: string;
    token: string;
    name: string;
    userId: string | null;
    avatar: string | null;
    // dés (Yams), signes (morpion) et jetons (quatre en ligne) choisis, null : les classiques
    dice: string | null;
    marks: string | null;
    discs: string | null;
    lastSeen: number;
    online: boolean;
    // robot : son niveau (1 à 5) ; null pour un humain
    bot: number | null;
};

// où un membre garde chaque sorte de style
const STYLE_FIELDS = {"dice-skin": "dice", "mark-style": "marks", "disc-style": "discs"} as const satisfies Record<StyleKind, keyof Member>;

export type RoomPhase = "lobby" | "playing";

// Fin d'une partie : classement (du premier au dernier) et membres présents à ce moment (ils voient le podium)
export type RoomResult = {
    id: number;
    game: RoomGameCode;
    // points : total du joueur dans les jeux à score (Yams), null sinon
    players: { id: string; name: string; avatar: string | null; seat: number; rank: number; points: number | null; marks: string | null; discs: string | null }[];
    audience: string[];
    // série finie : `points` compte les victoires ou les points de toute la série (null : une seule partie)
    series: { unit: SeriesUnit; target: number } | null;
    // fin de la partie (le plateau final, montré avec le résultat)
    state: unknown;
};

// Série en cours : total de chaque place, parties finies ; `between` : la suivante va commencer ;
// `won` : places qui ont gagné la dernière (vide : match nul)
export type RoomSeries = { unit: SeriesUnit; target: number; tally: number[]; games: number; between: boolean; won: number[] };

type Room = {
    code: string;
    game: RoomGameCode;
    phase: RoomPhase;
    hostId: string;
    members: Member[];
    // joueurs (sélectionnés au salon d'attente, à leur place en partie), dans l'ordre des places
    seats: string[];
    state: unknown;
    round: number;
    // victoires par membre, et matchs nuls
    scores: Record<string, number>;
    draws: number;
    result: RoomResult | null;
    version: number;
    createdAt: number;
    updatedAt: number;
    // coup de robot prévu (un seul à la fois)
    botPending: boolean;
    // réglages choisis pour chaque jeu
    settings: Partial<Record<RoomGameCode, Settings>>;
    series: RoomSeries | null;
    // dernier de la partie d'avant (réglage « Le perdant commence »)
    lastLoser: string | null;
    // exclus par l'administrateur : comptes et jetons qui ne peuvent plus entrer
    kicked: Set<string>;
};

export type RoomMemberView = {
    id: string; name: string; avatar: string | null; account: boolean; online: boolean; seat: number | null;
    dice: string | null;
    marks: string | null;
    discs: string | null;
    // robot : son niveau (1 à 5)
    bot: number | null;
};

export type RoomView = {
    code: string;
    game: RoomGameCode;
    phase: RoomPhase;
    // places du jeu choisi (au plus), et nombre de joueurs pour lancer (au moins)
    capacity: number;
    minPlayers: number;
    version: number;
    // moi (null : pas encore entré dans le salon, on ne voit que l'aperçu)
    you: string | null;
    hostId: string;
    members: RoomMemberView[];
    // joueurs (sélectionnés au salon d'attente, à leur place en partie), dans l'ordre des places
    seats: string[];
    state: unknown;
    round: number;
    scores: Record<string, number>;
    draws: number;
    // dernière partie finie (null : aucune, ou une nouvelle partie a été lancée depuis)
    result: RoomResult | null;
    // réglages du jeu choisi, et série en cours
    settings: Settings;
    series: RoomSeries | null;
};

// Salon vu par l'administrateur (liste : sans la partie)
export type AdminRoomSummary = {
    code: string;
    game: RoomGameCode;
    phase: RoomPhase;
    hostId: string;
    members: (RoomMemberView & { lastSeen: number })[];
    seats: string[];
    round: number;
    createdAt: number;
    updatedAt: number;
    // fermeture prévue faute d'humain connecté (null : quelqu'un est là)
    emptyClosesAt: number | null;
};

export type AdminRoomView = AdminRoomSummary & Omit<RoomView, keyof AdminRoomSummary>;

export class RoomError extends Error {
    constructor(message: string, readonly status = 400) {
        super(message);
    }
}

// Pseudo d'un invité : espaces resserrés, lettres, chiffres et quelques signes ; null s'il ne convient pas
export function cleanName(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const name = value.normalize("NFC").replace(/\s+/g, " ").trim();
    if (name.length < NAME_MIN || name.length > NAME_MAX) return null;
    return /^[\p{L}\p{N} _.'-]+$/u.test(name) ? name : null;
}

export const cleanCode = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const code = value.trim().toUpperCase();
    return code.length === CODE_LENGTH && [...code].every(c => CODE_LETTERS.includes(c)) ? code : null;
};

type Waiter = { version: number; resolve: () => void };

// Lance `fn` dans `ms` millisecondes (remplaçable dans les tests)
export type Schedule = (fn: () => void, ms: number) => void;
// Yams : les dés sont lancés pour de vrai (physique), avec le hasard du serveur
const serverRandom = () => randomInt(1_000_000_000) / 1_000_000_000;
const DICE_THROWER = {random: serverRandom, throw: (thrown: number[], kept: { i: number; pose: number[] }[]) => simulateThrow(thrown, kept, serverRandom)};

const defaultSchedule: Schedule = (fn, ms) => void setTimeout(fn, ms).unref();
// Temps de réflexion affiché d'un robot (le calcul lui-même est quasi instantané)
const BOT_DELAY_MS = 700;
const BOT_DELAY_SPREAD_MS = 600;
// Entre deux parties d'une série : le temps de voir la fin (après l'animation du dernier coup)
const BETWEEN_MS = 4_000;
// Match : au plus autant de parties que `target` × ce nombre (deux joueurs qui font toujours match nul)
const MAX_GAMES_FACTOR = 3;

export function createRooms(now: () => number = Date.now, schedule: Schedule = defaultSchedule) {
    const rooms = new Map<string, Room>();
    const waiters = new Map<string, Set<Waiter>>();

    function touch(room: Room) {
        room.version++;
        room.updatedAt = now();
        wakeBot(room);
        const list = waiters.get(room.code);
        if (!list) return;
        waiters.delete(room.code);
        for (const w of list) w.resolve();
    }

    // Au tour d'un robot : son coup est prévu après un court délai
    function wakeBot(room: Room) {
        if (room.phase !== "playing" || room.state === null || room.botPending || room.series?.between) return;
        const turn = (room.state as { turn: number }).turn;
        const bot = room.members.find(m => m.id === room.seats[turn]);
        if (!bot?.bot) return;
        room.botPending = true;
        schedule(() => {
            room.botPending = false;
            if (rooms.get(room.code) !== room || room.phase !== "playing" || room.series?.between || room.seats[(room.state as { turn: number }).turn] !== bot.id) return;
            const think = BOTS[room.game] as (s: unknown, level: number, random: (max: number) => number) => unknown;
            try {
                applyMove(room, room.seats.indexOf(bot.id), think(room.state, bot.bot!, max => randomInt(max)));
            } catch (err) {
                // coup refusé (ne devrait pas arriver) : on arrête la partie plutôt que de la bloquer
                console.error(`Robot ${bot.name} (${room.game}) :`, err);
                toLobby(room);
            }
            touch(room);
        }, BOT_DELAY_MS + randomInt(BOT_DELAY_SPREAD_MS) + ((ROOM_GAMES[room.game] as SeatGame<unknown>).pause?.(room.state) ?? 0));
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

    function memberByToken(room: Room, token: string | null): Member | undefined {
        return token ? room.members.find(m => m.token === token) : undefined;
    }

    function me(room: Room, token: string | null): Member {
        const member = memberByToken(room, token);
        if (!member) throw new RoomError("Tu n'es pas dans ce salon", 403);
        member.lastSeen = now();
        return member;
    }

    function host(room: Room, token: string | null): Member {
        const member = me(room, token);
        if (member.id !== room.hostId) throw new RoomError("Seul le chef du salon peut faire ça", 403);
        return member;
    }

    // Salon d'attente : places à jour (membres partis retirés, en trop si le jeu a moins de places, places libres
    // données aux spectateurs dans l'ordre d'arrivée)
    function fillSeats(room: Room) {
        if (room.phase !== "lobby") return;
        const capacity = ROOM_GAMES[room.game].maxSeats;
        room.seats = room.seats.filter(id => room.members.some(m => m.id === id)).slice(0, capacity);
        for (const m of room.members) {
            if (room.seats.length >= capacity) break;
            if (!room.seats.includes(m.id)) room.seats.push(m.id);
        }
    }

    // Retour au salon d'attente : les joueurs restent sélectionnés
    function toLobby(room: Room) {
        room.phase = "lobby";
        room.state = null;
        room.series = null;
        fillSeats(room);
    }

    const settingsOf = (room: Room): Settings => room.settings[room.game] ?? cleanSettings(room.game, null);

    // Nouvelle partie, avec les joueurs à leur place ; qui commence dépend du réglage
    function deal(room: Room) {
        const game = ROOM_GAMES[room.game] as SeatGame<unknown>;
        const settings = settingsOf(room);
        const players = room.seats.length;
        const loser = room.seats.indexOf(room.lastLoser ?? "");
        const seat = settings.first === "hasard" ? randomInt(players) : settings.first === "perdant" && loser >= 0 ? loser : null;
        room.state = game.start(seat === null ? room.round : game.roundFor?.(seat, players) ?? seat, players, settings);
    }

    function addMember(room: Room, identity: Identity, bot: number | null = null): Member {
        const member: Member = {
            id: randomUUID(), token: randomBytes(24).toString("base64url"), name: identity.name,
            userId: identity.userId, avatar: identity.userId ? identity.avatar : null,
            dice: identity.userId ? identity.dice ?? null : null,
            marks: identity.userId ? identity.marks ?? null : null,
            discs: identity.userId ? identity.discs ?? null : null,
            lastSeen: now(), online: true, bot,
        };
        room.members.push(member);
        return member;
    }

    // État de la partie tel que le voit ce membre (jeux de cartes : sa main seulement)
    function seen(room: Room, code: RoomGameCode, state: unknown, member: Member | undefined): unknown {
        const game = ROOM_GAMES[code] as SeatGame<unknown>;
        if (state === null || !game.view) return state;
        return game.view(state, member ? room.seats.indexOf(member.id) : -1);
    }

    function view(room: Room, member: Member | undefined): RoomView {
        return {
            code: room.code, game: room.game, phase: room.phase, capacity: ROOM_GAMES[room.game].maxSeats,
            minPlayers: ROOM_GAMES[room.game].minSeats, version: room.version, you: member?.id ?? null, hostId: room.hostId,
            members: room.members.map(m => ({
                id: m.id, name: m.name, avatar: m.avatar, account: m.userId !== null, online: m.online, dice: m.dice, marks: m.marks, discs: m.discs,
                seat: room.seats.includes(m.id) ? room.seats.indexOf(m.id) : null, bot: m.bot,
            })),
            seats: room.seats, state: seen(room, room.game, room.state, member), round: room.round, scores: room.scores, draws: room.draws,
            settings: settingsOf(room), series: room.series,
            result: room.result && {...room.result, state: seen(room, room.result.game, room.result.state, member)},
        };
    }

    // Dernière fois qu'un humain du salon a donné des nouvelles
    const lastHumanSeen = (room: Room) => Math.max(room.createdAt, ...room.members.filter(m => m.bot === null).map(m => m.lastSeen));

    function summary(room: Room): AdminRoomSummary {
        const seen = lastHumanSeen(room);
        return {
            code: room.code, game: room.game, phase: room.phase, hostId: room.hostId, seats: room.seats, round: room.round,
            members: view(room, undefined).members.map((m, i) => ({...m, lastSeen: room.members[i]!.lastSeen})),
            createdAt: room.createdAt, updatedAt: room.updatedAt,
            emptyClosesAt: now() - seen < ONLINE_MS ? null : seen + EMPTY_MS,
        };
    }

    function close(room: Room) {
        rooms.delete(room.code);
        touch(room);
    }

    function remove(room: Room, member: Member) {
        room.members = room.members.filter(m => m !== member);
        delete room.scores[member.id];
        // plus d'humain : le salon ferme
        if (!room.members.some(m => m.bot === null)) {
            close(room);
            return;
        }
        // un joueur en moins : retour au salon d'attente (la manche en cours ne compte pas)
        if (room.seats.includes(member.id)) toLobby(room);
        else fillSeats(room);
        if (room.hostId === member.id) room.hostId = room.members.find(m => m.bot === null)!.id;
        touch(room);
    }

    // Coup d'un joueur (humain ou robot) ; partie finie : résultat et retour au salon d'attente
    function applyMove(room: Room, seat: number, move: unknown) {
        const game = ROOM_GAMES[room.game] as SeatGame<unknown>;
        const next = game.play(room.state, seat, move);
        if (!next) throw new RoomError("Coup impossible");
        room.state = next;
        const ranks = game.ranks(next);
        if (!ranks) return;
        const last = Math.max(...ranks);
        room.lastLoser = last > 1 ? room.seats[ranks.indexOf(last)]! : null;
        room.round++;
        const series = room.series;
        if (series) {
            const gain = game.gain?.(next) ?? ranks.map(r => r === 1 && last > 1 ? 1 : 0);
            series.tally = series.tally.map((t, i) => t + gain[i]!);
            series.games++;
            series.won = last > 1 ? ranks.flatMap((r, i) => r === 1 ? [i] : []) : [];
            const over = series.tally.some(t => t >= series.target) || (series.unit === "wins" && series.games >= series.target * MAX_GAMES_FACTOR);
            if (!over) {
                series.between = true;
                schedule(() => {
                    if (rooms.get(room.code) !== room || room.series !== series) return;
                    series.between = false;
                    deal(room);
                    touch(room);
                }, BETWEEN_MS + (game.pause?.(next) ?? 0));
                return;
            }
            finish(room, next, series.tally.map(t => 1 + series.tally.filter(o => o > t).length), series.tally);
        } else finish(room, next, ranks, game.points?.(next) ?? null);
    }

    // Fin de la partie (ou de la série) : le résultat, et tout le monde revient au salon d'attente
    function finish(room: Room, state: unknown, ranks: number[], points: number[] | null) {
        const players = room.seats.map((id, seat) => {
            const m = room.members.find(x => x.id === id)!;
            return {id, name: m.name, avatar: m.avatar, seat, rank: ranks[seat]!, points: points?.[seat] ?? null, marks: m.marks, discs: m.discs};
        }).sort((x, y) => x.rank - y.rank);
        // tout le monde premier : match nul ; sinon une victoire de plus pour chaque premier
        if (players.every(p => p.rank === 1)) room.draws++;
        else for (const p of players.filter(p => p.rank === 1)) room.scores[p.id] = (room.scores[p.id] ?? 0) + 1;
        const series = room.series && {unit: room.series.unit, target: room.series.target};
        room.result = {id: room.round, game: room.game, players, audience: room.members.map(m => m.id), series, state};
        toLobby(room);
    }

    return {
        create(game: RoomGameCode, identity: Identity): { code: string; token: string } {
            if (rooms.size >= MAX_ROOMS) throw new RoomError("Trop de salons ouverts en ce moment, réessaie dans un moment", 503);
            const code = newCode();
            const room: Room = {
                code, game, phase: "lobby", hostId: "", members: [], seats: [], state: null, round: 0,
                scores: {}, draws: 0, result: null, version: 1, createdAt: now(), updatedAt: now(), botPending: false, kicked: new Set(),
                settings: {}, series: null, lastLoser: null,
            };
            const member = addMember(room, identity);
            room.hostId = member.id;
            fillSeats(room);
            rooms.set(code, room);
            return {code, token: member.token};
        },

        // Style choisi dans la boutique pendant qu'on est dans un salon : tout le salon le voit tout de suite
        setStyle(userId: string, kind: StyleKind, id: string | null): void {
            const field = STYLE_FIELDS[kind];
            for (const room of rooms.values()) {
                const member = room.members.find(m => m.userId === userId);
                if (!member || member[field] === id) continue;
                member[field] = id;
                touch(room);
            }
        },

        // Entrer dans le salon ; déjà dedans (même jeton, ou même compte) : on garde sa place
        join(code: string, identity: Identity, token: string | null): { token: string } {
            const room = find(code);
            const known = memberByToken(room, token)
                ?? (identity.userId ? room.members.find(m => m.userId === identity.userId) : undefined);
            if (known) {
                known.lastSeen = now();
                // style changé dans la boutique depuis : pris en revenant
                if (identity.userId) {
                    for (const field of Object.values(STYLE_FIELDS)) {
                        const id = identity[field] ?? null;
                        if (known[field] === id) continue;
                        known[field] = id;
                        touch(room);
                    }
                }
                return {token: known.token};
            }
            if ((token && room.kicked.has(token)) || (identity.userId && room.kicked.has(identity.userId))) {
                throw new RoomError("Tu as été exclu de ce salon", 403);
            }
            if (room.members.length >= MAX_MEMBERS) throw new RoomError("Ce salon est complet");
            const taken = identity.name.toLocaleLowerCase("fr");
            if (room.members.some(m => m.name.toLocaleLowerCase("fr") === taken)) {
                throw new RoomError(identity.userId ? "Un invité porte déjà ton pseudo dans ce salon" : "Ce pseudo est déjà pris dans ce salon", 409);
            }
            addMember(room, identity);
            fillSeats(room);
            touch(room);
            return {token: room.members.at(-1)!.token};
        },

        view(code: string, token: string | null): RoomView {
            const room = find(code);
            const member = memberByToken(room, token);
            if (member) {
                member.lastSeen = now();
                if (!member.online) {
                    member.online = true;
                    touch(room);
                }
            }
            return view(room, member);
        },

        // Attend une version plus récente que `version` (au plus WAIT_MS) ; `signal` : la requête a été abandonnée
        async wait(code: string, version: number, signal: AbortSignal, timeoutMs = WAIT_MS): Promise<void> {
            const room = find(code);
            if (room.version !== version) return;
            await new Promise<void>(resolve => {
                const list = waiters.get(code) ?? new Set<Waiter>();
                waiters.set(code, list);
                const done = () => {
                    clearTimeout(timer);
                    list.delete(waiter);
                    signal.removeEventListener("abort", done);
                    resolve();
                };
                const waiter: Waiter = {version, resolve: done};
                const timer = setTimeout(done, timeoutMs);
                signal.addEventListener("abort", done);
                list.add(waiter);
            });
        },

        play(code: string, token: string | null, move: unknown) {
            const room = find(code);
            const member = me(room, token);
            const seat = room.seats.indexOf(member.id);
            if (seat < 0) throw new RoomError("Tu regardes la partie, tu ne joues pas");
            if (room.phase !== "playing" || room.state === null) throw new RoomError("La partie n'a pas commencé");
            applyMove(room, seat, move);
            touch(room);
        },

        // Chef, au salon d'attente : choisir le jeu (les points repartent de zéro)
        choose(code: string, token: string | null, game: RoomGameCode) {
            const room = find(code);
            host(room, token);
            if (room.phase !== "lobby") throw new RoomError("Reviens au salon d'attente pour changer de jeu");
            if (room.game === game) return;
            room.game = game;
            room.scores = {};
            room.draws = 0;
            room.round = 0;
            room.lastLoser = null;
            fillSeats(room);
            touch(room);
        },

        // Chef, au salon d'attente : régler le jeu choisi (une valeur inconnue devient celle par défaut)
        configure(code: string, token: string | null, settings: unknown) {
            const room = find(code);
            host(room, token);
            if (room.phase !== "lobby") throw new RoomError("Reviens au salon d'attente pour changer les réglages");
            room.settings[room.game] = cleanSettings(room.game, settings);
            touch(room);
        },

        // Chef : lancer la partie ; les premiers arrivés prennent les places
        start(code: string, token: string | null) {
            const room = find(code);
            host(room, token);
            if (room.phase !== "lobby") throw new RoomError("La partie est déjà lancée");
            const game = ROOM_GAMES[room.game] as SeatGame<unknown>;
            fillSeats(room);
            if (room.seats.length < game.minSeats) throw new RoomError(`Il faut au moins ${game.minSeats} joueurs pour lancer la partie`);
            room.phase = "playing";
            room.result = null;
            const series = game.series?.(settingsOf(room)) ?? null;
            room.series = series && {...series, tally: room.seats.map(() => 0), games: 0, between: false, won: []};
            deal(room);
            touch(room);
        },

        // Chef, au salon d'attente : le spectateur `spectatorId` prend la place du joueur `playerId`
        swap(code: string, token: string | null, playerId: unknown, spectatorId: unknown) {
            const room = find(code);
            host(room, token);
            if (room.phase !== "lobby") throw new RoomError("Reviens au salon d'attente pour changer les joueurs");
            const seat = room.seats.indexOf(playerId as string);
            const spectator = room.members.find(m => m.id === spectatorId);
            if (seat < 0 || !spectator || room.seats.includes(spectator.id)) throw new RoomError("Échange impossible");
            room.seats[seat] = spectator.id;
            touch(room);
        },

        // Chef : retour au salon d'attente (la manche en cours ne compte pas)
        lobby(code: string, token: string | null) {
            const room = find(code);
            host(room, token);
            if (room.phase === "lobby") return;
            toLobby(room);
            touch(room);
        },

        // Chef, au salon d'attente : ajouter un robot de niveau `level` (1 à 5)
        addBot(code: string, token: string | null, level: number) {
            const room = find(code);
            host(room, token);
            if (room.phase !== "lobby") throw new RoomError("Reviens au salon d'attente pour ajouter un robot");
            if (room.members.length >= MAX_MEMBERS) throw new RoomError("Ce salon est complet");
            const taken = new Set(room.members.map(m => m.name.toLocaleLowerCase("fr")));
            const name = BOT_NAMES.find(n => !taken.has(n.toLocaleLowerCase("fr"))) ?? `Robot ${room.members.length + 1}`;
            const bot = addMember(room, {userId: null, name}, level);
            // icône de profil : graine a-z0-9 tirée du nom
            bot.avatar = `robot${name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "")}`;
            fillSeats(room);
            touch(room);
        },

        // Chef : retirer un robot (en pleine partie, s'il joue : retour au salon d'attente)
        removeBot(code: string, token: string | null, botId: unknown) {
            const room = find(code);
            host(room, token);
            const bot = room.members.find(m => m.id === botId && m.bot !== null);
            if (!bot) throw new RoomError("Ce robot n'est pas dans le salon");
            remove(room, bot);
        },

        leave(code: string, token: string | null) {
            const room = find(code);
            remove(room, me(room, token));
        },

        // Toutes les quelques secondes : présence (en ligne / hors ligne) et fermeture des salons abandonnés
        sweep() {
            const t = now();
            for (const room of rooms.values()) {
                if (t - room.updatedAt > IDLE_MS || t - lastHumanSeen(room) > EMPTY_MS) {
                    close(room);
                    continue;
                }
                let changed = false;
                for (const m of room.members) {
                    if (m.bot !== null) continue;
                    const online = t - m.lastSeen < ONLINE_MS;
                    if (online !== m.online) {
                        m.online = online;
                        changed = true;
                    }
                }
                if (changed) touch(room);
            }
        },

        // Administrateur : tous les salons, les plus récents d'abord
        adminList(): AdminRoomSummary[] {
            return [...rooms.values()].sort((a, b) => b.createdAt - a.createdAt).map(summary);
        },

        // Administrateur : le salon et la partie comme un spectateur, sans en être membre (personne ne le voit)
        adminView(code: string): AdminRoomView {
            const room = find(code);
            return {...view(room, undefined), ...summary(room)};
        },

        adminClose(code: string) {
            close(find(code));
        },

        // Exclure un membre (humain ou robot) : il ne peut plus revenir dans ce salon
        adminKick(code: string, memberId: unknown) {
            const room = find(code);
            const member = room.members.find(m => m.id === memberId);
            if (!member) throw new RoomError("Ce membre n'est plus dans le salon", 404);
            if (member.bot === null) {
                room.kicked.add(member.token);
                if (member.userId) room.kicked.add(member.userId);
            }
            remove(room, member);
        },

        adminLobby(code: string) {
            const room = find(code);
            if (room.phase === "lobby") return;
            toLobby(room);
            touch(room);
        },

        adminHost(code: string, memberId: unknown) {
            const room = find(code);
            const member = room.members.find(m => m.id === memberId && m.bot === null);
            if (!member) throw new RoomError("Seul un humain du salon peut en être le chef");
            if (room.hostId === member.id) return;
            room.hostId = member.id;
            touch(room);
        },

        // Pour les tests et les statistiques
        size: () => rooms.size,
    };
}

export type Rooms = ReturnType<typeof createRooms>;

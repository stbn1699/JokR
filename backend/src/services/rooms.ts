import {randomBytes, randomInt, randomUUID} from "node:crypto";
import {morpionOver, morpionPlay, morpionStart, type MorpionState} from "../utils/morpion.js";
import {ultimeOver, ultimePlay, ultimeStart, type UltimeState} from "../utils/morpionUltime.js";
import {quatreOver, quatrePlay, quatreStart, type QuatreState} from "../utils/quatreEnLigne.js";
import {billardOver, billardPlay, billardStart, type BillardState} from "../utils/billard.js";
import {shotDuration} from "../utils/billardPhysics.js";
import {footClock, footOver, footPause, footPlay, footStart, type FootState, footTick, footView} from "../utils/foot.js";
import {
    CHROMO_MAX_PLAYERS, CHROMO_MIN_PLAYERS, chromoPause, chromoPlay, chromoPoints, chromoRanks, chromoStart, type ChromoState, chromoView,
} from "../utils/chromo.js";
import {
    POKER_MAX_PLAYERS, POKER_MIN_PLAYERS, pokerClock, pokerClose, pokerGains, pokerPlay, pokerRanks, pokerRefunds, pokerStart, type PokerTableState,
    pokerTick, pokerView,
} from "../utils/pokerTable.js";
import type {PokerBank} from "./pokerBank.js";
import {BOTS} from "../utils/bots/index.js";
import {BOT_NAMES} from "../utils/bots/levels.js";
import {yamsPlay, yamsRanks, yamsRules, yamsSeatTotal, yamsStart, type YamsState} from "../utils/yams.js";
import type {StyleKind} from "../utils/gameStyles.js";
import {SHAKE_MS, throwDuration} from "../utils/yamsDice.js";
import {cleanSettings, type Settings, type SettingsOf, stakeOf} from "../utils/gameSettings.js";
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
 * - Joueur absent (onglet fermé sans « Quitter », téléphone en veille) : sans nouvelles depuis ABSENT_MS, un robot joue à
 *   ses tours (`replaced`) tant qu'un autre humain est là ; il reprend sa place dès qu'il revient. Si c'est le chef, un
 *   humain connecté le remplace, jusqu'à son retour (`absentHost`).
 * - Poker : les mains s'enchaînent à la même table. Une minuterie (`clock`) couche les absents, donc aucun robot ne joue
 *   à leur place ; un joueur qui part emporte ses jetons et la table continue ; le chef qui arrête laisse finir la main.
 *   Pour des crédits (réglage `stakes`) : chaque joueur accepte la cave (`stake`), elle est retirée de son compte au
 *   lancement (`launch`, services/pokerBank.ts) et ses jetons lui sont rendus à son départ ou à la fin.
 * - Mise en crédits (réglage `bet` des autres jeux) : même accord et même retrait que la cave du poker. Le premier prend
 *   tout, les ex æquo partagent. Partir en pleine partie, c'est perdre sa mise : à deux l'autre gagne, à plusieurs un robot
 *   finit pour lui sans pouvoir gagner. Le chef ne peut pas annuler, et un coup trop long (BET_TURN_MS) est joué par un
 *   robot. Salon fermé ou serveur arrêté : chacun récupère sa mise.
 * - Temps par coup (`timer`, foot) : écoulé, le jeu dit ce qui se passe (le tour passe). Rien ne court pendant le tour d'un
 *   robot ni quand plus aucun humain n'est connecté.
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
    // temps limité pour jouer (foot) : ce qu'on attend d'un humain, et ce qui se passe quand le temps est écoulé. Sans
    // limite (null), une partie avec une mise garde sa propre minuterie (BET_TURN_MS).
    timer?: { clock: (state: S) => { key: string; ms: number } | null; tick: (state: S) => S };
    // jeu à table (poker) : minuterie en cours et ce qui se passe quand elle sonne, départ d'un joueur sans arrêter la
    // partie, arrêt demandé par le chef. Un absent n'y est pas remplacé par un robot : la minuterie s'en charge.
    table?: {
        clock: (state: S) => { key: string; ms: number } | null;
        tick: (state: S) => S;
        leave: (state: S, seat: number) => S | null;
        close: (state: S) => S;
    };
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
    foot: {
        name: "Foot de palets",
        minSeats: 2,
        maxSeats: 2,
        start: (round: number, _players: number, settings: SettingsOf<"foot">) => footStart(round, settings),
        series: matchSeries,
        play: footPlay,
        ranks: (s: FootState) => footOver(s) ? duelRanks(s.winner) : null,
        points: (s: FootState) => s.score,
        view: footView,
        pause: footPause,
        timer: {clock: footClock, tick: footTick},
    },
    poker: {
        name: "Poker",
        minSeats: POKER_MIN_PLAYERS,
        maxSeats: POKER_MAX_PLAYERS,
        start: (round: number, players: number, settings: SettingsOf<"poker">) => pokerStart(round, players, max => randomInt(max), settings),
        play: (s: PokerTableState, seat: number, move: unknown) => pokerPlay(s, seat, move, max => randomInt(max)),
        ranks: pokerRanks,
        points: pokerGains,
        view: pokerView,
        table: {
            clock: pokerClock,
            tick: (s: PokerTableState) => pokerTick(s, max => randomInt(max)),
            leave: (s: PokerTableState, seat: number) => pokerPlay(s, seat, {type: "leave"}, max => randomInt(max)),
            close: pokerClose,
        },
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
// joueur absent depuis ce délai : un robot de ce niveau joue à sa place, et un autre humain devient chef
export const ABSENT_MS = 60_000;
const STAND_IN_LEVEL = 3;
export const WAIT_MS = 25_000;
const MAX_ROOMS = 5_000;
const MAX_MEMBERS = 12;
export const NAME_MIN = 2;
export const NAME_MAX = 16;

// dice, marks, discs : dés (Yams), signes (morpion) et jetons (quatre en ligne) choisis par le joueur, null ou absent : les classiques
export type Identity = { userId: string; name: string; avatar: string | null; dice?: string | null; marks?: string | null; discs?: string | null } | { userId: null; name: string };

// Partie jouée pour des crédits : la somme mise par chacun, les coups joués (minuterie), les comptes assis (par place), ceux déjà payés, et la dernière main enregistrée ;
// `queue` : les écritures en base, l'une après l'autre
type MoneyTable = { id: string; stake: number; moves: number; users: string[]; paid: Set<number>; hand: number; queue: Promise<void> };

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
    // absent : un robot joue à sa place
    replaced: boolean;
    // cave ou mise acceptée pour la prochaine partie (crédits), null : pas encore
    stake: number | null;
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
    // points : total du joueur dans les jeux à score (Yams), null sinon ; credits : gagnés ou perdus (mise)
    players: { id: string; name: string; avatar: string | null; seat: number; rank: number; points: number | null; credits: number | null; marks: string | null; discs: string | null }[];
    audience: string[];
    // mise en crédits de chacun (null : rien en jeu ; le poker compte ses jetons dans `points`), et joueur parti qui a mis fin à la partie
    bet: number | null;
    forfeit: string | null;
    // série finie : `points` compte les victoires ou les points de toute la série (null : une seule partie)
    series: { unit: SeriesUnit; target: number } | null;
    // fin de la partie (le plateau final, montré avec le résultat ; null si un départ l'a arrêtée)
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
    // chef absent, remplacé jusqu'à son retour
    absentHost: string | null;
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
    // joueurs partis en pleine partie d'un jeu à table ou avec une mise (leur place reste, avec leur nom)
    gone: Member[];
    // minuterie du jeu à table, ou d'une partie avec une mise : ce qu'on attend, et quand elle sonne
    clock: { key: string; at: number; ms: number } | null;
    money: MoneyTable | null;
    // caves en train d'être retirées : rien ne change au salon d'attente pendant ce temps
    launching: boolean;
    // exclus par l'administrateur : comptes et jetons qui ne peuvent plus entrer
    kicked: Set<string>;
};

export type RoomMemberView = {
    id: string; name: string; avatar: string | null; account: boolean; online: boolean; seat: number | null;
    dice: string | null;
    marks: string | null;
    discs: string | null;
    // absent : un robot joue à sa place
    replaced: boolean;
    // a accepté la cave ou la mise de la prochaine partie
    staked: boolean;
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
    // joueurs partis en pleine partie, dont la place reste (poker, partie avec une mise)
    gone: { id: string; name: string; avatar: string | null }[];
    // minuterie (poker, partie avec une mise) : temps restant à l'envoi, et durée totale (ms)
    clock: { left: number; ms: number } | null;
    // mise de chacun dans la partie en cours, hors poker (null : rien en jeu)
    bet: number | null;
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
// Partie avec une mise : temps pour jouer un coup, sinon un robot le joue (un perdant ne peut pas bloquer la partie)
export const BET_TURN_MS = 90_000;
// Match : au plus autant de parties que `target` × ce nombre (deux joueurs qui font toujours match nul)
const MAX_GAMES_FACTOR = 3;
// Crédits à rendre : nombre d'essais si la base ne répond pas (ensuite, rendus au prochain démarrage)
const PAY_TRIES = 5;

// Pot d'une partie avec mise : aux premiers, à parts égales (un reste va aux premières places)
export function splitPot(stake: number, ranks: number[]): number[] {
    const first = ranks.flatMap((r, seat) => r === 1 ? [seat] : []);
    const pot = stake * ranks.length;
    const share = Math.floor(pot / first.length);
    return ranks.map((_, seat) => first.includes(seat) ? share + (first.indexOf(seat) < pot - share * first.length ? 1 : 0) : 0);
}

// bank : crédits des caves et des mises (absent : on ne joue que pour le plaisir) ; closing : mise à jour du site en
// préparation, les tables s'arrêtent à la fin de la main
export type RoomsOptions = { bank?: PokerBank; closing?: () => boolean };

export function createRooms(now: () => number = Date.now, schedule: Schedule = defaultSchedule, {bank, closing}: RoomsOptions = {}) {
    const rooms = new Map<string, Room>();
    const waiters = new Map<string, Set<Waiter>>();

    function touch(room: Room) {
        room.version++;
        room.updatedAt = now();
        armClock(room);
        wakeBot(room);
        const list = waiters.get(room.code);
        if (!list) return;
        waiters.delete(room.code);
        for (const w of list) w.resolve();
    }

    const tableOf = (room: Room) => (ROOM_GAMES[room.game] as SeatGame<unknown>).table;

    // Partie avec une mise, au tour d'un humain qui est là (les autres : voir onTurn) : le temps de jouer son coup
    function betClock(room: Room): { key: string; ms: number } | null {
        if (!room.money || room.series?.between || onTurn(room) || !room.members.some(m => m.online)) return null;
        const pause = (ROOM_GAMES[room.game] as SeatGame<unknown>).pause?.(room.state) ?? 0;
        return {key: `${room.money.id}-${room.money.moves}`, ms: BET_TURN_MS + pause};
    }

    // Jeu au temps limité, au tour d'un humain : le temps du jeu (sinon celui de la mise)
    function turnClock(room: Room): { key: string; ms: number; timed: boolean } | null {
        const {timer} = ROOM_GAMES[room.game] as SeatGame<unknown>;
        const idle = room.series?.between || onTurn(room) || !room.members.some(m => m.bot === null && m.online);
        const clock = timer && !idle ? timer.clock(room.state) : null;
        if (clock) return {...clock, timed: true};
        const bet = betClock(room);
        return bet && {...bet, timed: false};
    }

    // Une minuterie par action attendue (`key`), sans effet si l'action est arrivée avant
    function armClock(room: Room) {
        const table = tableOf(room);
        const running = rooms.get(room.code) === room && room.phase === "playing" && room.state !== null;
        const wanted = !running ? null : table ? table.clock(room.state) : turnClock(room);
        if (wanted?.key === room.clock?.key) return;
        room.clock = wanted && {key: wanted.key, ms: wanted.ms, at: now() + wanted.ms};
        if (!wanted) return;
        const clock = room.clock;
        schedule(() => {
            if (rooms.get(room.code) !== room || room.clock !== clock || room.state === null) return;
            if (table) advance(room, table.tick(closing?.() ? table.close(room.state) : room.state));
            else if ("timed" in wanted && wanted.timed) advance(room, (ROOM_GAMES[room.game] as SeatGame<unknown>).timer!.tick(room.state));
            else playFor(room, room.seats[(room.state as { turn: number }).turn]!, STAND_IN_LEVEL);
            touch(room);
        }, wanted.ms);
    }

    // Écriture en base des crédits d'une table, après les précédentes ; réessayée si la base ne répond pas
    function bankWrite(money: MoneyTable, write: () => Promise<void>, tries = 1) {
        money.queue = money.queue.then(async () => {
            for (let i = 1; ; i++) {
                try {
                    return await write();
                } catch (err) {
                    console.error(`Crédits en jeu, partie ${money.id} :`, err);
                    if (i >= tries) return;
                    await new Promise(r => setTimeout(r, 1000 * i));
                }
            }
        });
    }

    // Crédits de la table à jour : ceux qui sont partis sont payés, les jetons enregistrés à chaque fin de main
    function syncMoney(room: Room) {
        const {money} = room;
        if (!money || !bank || room.state === null || !tableOf(room)) return;
        const s = room.state as PokerTableState;
        s.players.forEach((p, seat) => p.left && payOut(money, seat, p.stack));
        if (s.street !== "showdown" || money.hand === s.hand) return;
        money.hand = s.hand;
        const stacks = s.players.flatMap((p, seat) => money.paid.has(seat) ? [] : [{userId: money.users[seat]!, stack: p.stack}]);
        bankWrite(money, () => bank.save(money.id, stacks));
    }

    function payOut(money: MoneyTable, seat: number, stack: number) {
        if (!bank || money.paid.has(seat)) return;
        money.paid.add(seat);
        bankWrite(money, () => bank.pay(money.id, money.users[seat]!, stack), PAY_TRIES);
    }

    // La partie s'arrête, finie ou non : chacun récupère ses jetons ou sa mise (sauf ce qui est déjà réglé)
    function settle(room: Room) {
        const {money} = room;
        room.money = null;
        if (!money || room.state === null) return;
        const stacks = tableOf(room) ? pokerRefunds(room.state as PokerTableState) : room.seats.map(() => money.stake);
        stacks.forEach((stack, seat) => payOut(money, seat, stack));
    }

    // Partie finie : le pot aux premiers. Rend ce que chacun touche.
    function payPot(money: MoneyTable, ranks: number[]): number[] {
        const stacks = splitPot(money.stake, ranks);
        // d'abord écrits ensemble : si le serveur s'arrête au milieu des paiements, personne n'est payé en trop
        if (bank) bankWrite(money, () => bank.save(money.id, stacks.map((stack, seat) => ({userId: money.users[seat]!, stack}))), PAY_TRIES);
        stacks.forEach((stack, seat) => payOut(money, seat, stack));
        return stacks;
    }

    // Membre dont c'est le tour, et niveau du robot qui joue pour lui (null : il joue lui-même)
    function onTurn(room: Room): { member: Member; level: number } | null {
        const id = room.seats[(room.state as { turn: number }).turn];
        const gone = room.gone.find(m => m.id === id);
        const member = room.members.find(m => m.id === id) ?? gone;
        const level = member?.bot ?? ((gone || member?.replaced) && !tableOf(room) ? STAND_IN_LEVEL : null);
        return member && level !== null ? {member, level} : null;
    }

    // Un robot joue un coup pour cette place
    function playFor(room: Room, id: string, level: number) {
        const think = BOTS[room.game] as (s: unknown, level: number, random: (max: number) => number) => unknown;
        try {
            applyMove(room, room.seats.indexOf(id), think(room.state, level, max => randomInt(max)));
        } catch (err) {
            // coup refusé (ne devrait pas arriver) : on arrête la partie plutôt que de la bloquer
            console.error(`Robot (${room.game}) :`, err);
            toLobby(room);
        }
    }

    // Au tour d'un robot (ou d'un absent) : son coup est prévu après un court délai
    function wakeBot(room: Room) {
        if (room.phase !== "playing" || room.state === null || room.botPending || room.series?.between) return;
        const planned = onTurn(room);
        if (!planned) return;
        room.botPending = true;
        schedule(() => {
            room.botPending = false;
            if (rooms.get(room.code) !== room || room.phase !== "playing" || room.state === null) return;
            const player = onTurn(room);
            // entre-temps l'absent est revenu, ou le tour a changé : on revoit qui doit jouer
            if (room.series?.between || player?.member !== planned.member) {
                wakeBot(room);
                return;
            }
            playFor(room, player.member.id, player.level);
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

    // Un membre donne des nouvelles : de nouveau en ligne, il reprend sa place à son robot et son rôle de chef
    function seenNow(room: Room, member: Member) {
        member.lastSeen = now();
        const hostBack = room.absentHost === member.id;
        if (member.online && !member.replaced && !hostBack) return;
        member.online = true;
        member.replaced = false;
        if (hostBack) {
            room.hostId = member.id;
            room.absentHost = null;
        }
        touch(room);
    }

    function me(room: Room, token: string | null): Member {
        const member = memberByToken(room, token);
        if (!member) throw new RoomError("Tu n'es pas dans ce salon", 403);
        seenNow(room, member);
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
        settle(room);
        room.phase = "lobby";
        room.state = null;
        room.series = null;
        room.gone = [];
        for (const m of room.members) m.stake = null;
        fillSeats(room);
    }

    const settingsOf = (room: Room): Settings => room.settings[room.game] ?? cleanSettings(room.game, null);

    // Cave ou mise de la prochaine partie, null : pas de crédits en jeu
    const moneyCave = (room: Room): number | null => stakeOf(room.game, settingsOf(room));

    // Début de la partie avec les joueurs assis
    function begin(room: Room) {
        room.phase = "playing";
        room.result = null;
        const series = (ROOM_GAMES[room.game] as SeatGame<unknown>).series?.(settingsOf(room)) ?? null;
        room.series = series && {...series, tally: room.seats.map(() => 0), games: 0, between: false, won: []};
        deal(room);
        touch(room);
    }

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
            lastSeen: now(), online: true, replaced: false, stake: null, bot,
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
                seat: room.seats.includes(m.id) ? room.seats.indexOf(m.id) : null, replaced: m.replaced && !tableOf(room), staked: m.stake !== null, bot: m.bot,
            })),
            seats: room.seats, state: seen(room, room.game, room.state, member), round: room.round, scores: room.scores, draws: room.draws,
            settings: settingsOf(room), series: room.series, gone: room.gone.map(m => ({id: m.id, name: m.name, avatar: m.avatar})),
            clock: room.clock && {left: Math.max(0, room.clock.at - now()), ms: room.clock.ms},
            bet: room.money && !tableOf(room) ? room.money.stake : null,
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
        settle(room);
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
        const table = tableOf(room);
        const seat = room.seats.indexOf(member.id);
        // jeu à table : il se couche, emporte ses jetons, et les autres continuent
        if (room.phase === "playing" && table && seat >= 0) {
            room.gone.push(member);
            const next = table.leave(room.state, seat);
            if (next) advance(room, next);
        } else if (room.phase === "playing" && room.money && seat >= 0) {
            // mise en jeu : la sienne est perdue ; s'il reste un seul joueur, il gagne, sinon un robot finit pour lui
            room.gone.push(member);
            const left = room.seats.filter(id => !room.gone.some(m => m.id === id));
            if (left.length === 1) {
                room.round++;
                finish(room, room.state, room.seats.map(id => id === left[0] ? 1 : 2), null, member.name);
            }
        } else if (seat >= 0) toLobby(room); // un joueur en moins : retour au salon d'attente (la manche en cours ne compte pas)
        else fillSeats(room);
        if (room.absentHost === member.id) room.absentHost = null;
        if (room.hostId === member.id) room.hostId = (room.members.find(m => m.bot === null && m.online) ?? room.members.find(m => m.bot === null)!).id;
        touch(room);
    }

    // Coup d'un joueur (humain ou robot) ; partie finie : résultat et retour au salon d'attente
    function applyMove(room: Room, seat: number, move: unknown) {
        const game = ROOM_GAMES[room.game] as SeatGame<unknown>;
        const next = game.play(room.state, seat, move);
        if (!next) throw new RoomError("Coup impossible");
        advance(room, next);
    }

    // Nouvel état de la partie : fin, partie suivante d'une série, ou ça continue
    function advance(room: Room, next: unknown) {
        const game = ROOM_GAMES[room.game] as SeatGame<unknown>;
        room.state = next;
        if (room.money) room.money.moves++;
        syncMoney(room);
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
    // (`forfeit` : nom du joueur dont le départ l'arrête)
    function finish(room: Room, state: unknown, given: number[], points: number[] | null, forfeit: string | null = null) {
        const table = tableOf(room);
        const money = table ? null : room.money;
        // mise en jeu : ceux qui sont partis passent derniers, même si leur robot a bien joué
        const out = room.seats.map(id => !!money && room.gone.some(m => m.id === id));
        const ranks = given.map((rank, i) => 1 + given.filter((r, j) => out[i] ? !out[j] : !out[j] && r < rank).length);
        const paid = money && payPot(money, ranks);
        const players = room.seats.map((id, seat) => {
            const m = room.members.find(x => x.id === id) ?? room.gone.find(x => x.id === id)!;
            return {id, name: m.name, avatar: m.avatar, seat, rank: ranks[seat]!, points: points?.[seat] ?? null, credits: money && paid ? paid[seat]! - money.stake : null, marks: m.marks, discs: m.discs};
        }).sort((x, y) => x.rank - y.rank);
        // tout le monde premier : match nul ; sinon une victoire de plus pour chaque premier
        if (players.every(p => p.rank === 1)) room.draws++;
        else for (const p of players.filter(p => p.rank === 1 && room.members.some(m => m.id === p.id))) room.scores[p.id] = (room.scores[p.id] ?? 0) + 1;
        const series = room.series && {unit: room.series.unit, target: room.series.target};
        // jeu à table : les places changent au retour au salon, on ne garde que ce que tout le monde a vu
        const seenByAll = forfeit ? null : table ? seen(room, room.game, state, undefined) : state;
        room.result = {id: room.round, game: room.game, players, audience: room.members.map(m => m.id), bet: money?.stake ?? null, forfeit, series, state: seenByAll};
        toLobby(room);
    }

    return {
        create(game: RoomGameCode, identity: Identity): { code: string; token: string } {
            if (rooms.size >= MAX_ROOMS) throw new RoomError("Trop de salons ouverts en ce moment, réessaie dans un moment", 503);
            const code = newCode();
            const room: Room = {
                code, game, phase: "lobby", hostId: "", absentHost: null, members: [], seats: [], state: null, round: 0,
                scores: {}, draws: 0, result: null, version: 1, createdAt: now(), updatedAt: now(), botPending: false, kicked: new Set(),
                settings: {}, series: null, lastLoser: null, gone: [], clock: null, money: null, launching: false,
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
                seenNow(room, known);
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
            if (member) seenNow(room, member);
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
            if (room.launching) throw new RoomError("La partie se lance");
            if (room.game === game) return;
            for (const m of room.members) m.stake = null;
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
            if (room.launching) throw new RoomError("La partie se lance");
            room.settings[room.game] = cleanSettings(room.game, settings);
            // autre mise, autres règles : chacun doit accepter de nouveau
            for (const m of room.members) m.stake = null;
            touch(room);
        },

        // Compte d'un membre d'après son jeton de salon (null : invité)
        accountOf: (code: string, token: string | null): string | null => me(find(code), token).userId,

        // Joueur : accepter la cave ou la mise (`cave`, celle qu'il a vue) de la prochaine partie, ou changer d'avis (null)
        stake(code: string, token: string | null, cave: unknown) {
            const room = find(code);
            const member = me(room, token);
            if (room.phase !== "lobby" || room.launching) throw new RoomError("La partie est déjà lancée");
            if (cave === null) member.stake = null;
            else {
                const wanted = moneyCave(room);
                if (wanted === null) throw new RoomError("Cette partie se joue pour le plaisir");
                if (cave !== wanted) throw new RoomError("La mise vient de changer, regarde le nouveau montant", 409);
                if (!member.userId) throw new RoomError("Il faut un compte pour jouer des crédits");
                if (!room.seats.includes(member.id)) throw new RoomError("Il n'y a plus de place dans cette partie");
                member.stake = wanted;
            }
            touch(room);
        },

        // Chef : lancer la partie. Pour des crédits : seuls ceux qui ont accepté la cave ou la mise jouent, et elle est
        // retirée de leur compte avant de commencer
        async launch(code: string, token: string | null): Promise<void> {
            const room = find(code);
            host(room, token);
            const cave = moneyCave(room);
            if (cave === null || room.phase !== "lobby") return this.start(code, token);
            if (!bank) throw new RoomError("Les crédits ne sont pas disponibles en ce moment");
            if (room.launching) throw new RoomError("La partie se lance");
            const seated = room.seats.map(id => room.members.find(m => m.id === id)!);
            if (seated.some(m => m.bot !== null)) throw new RoomError("Pas de robots quand on joue des crédits : retire-les, ou joue sans crédits");
            const players = seated.filter(m => m.stake === cave && m.userId !== null);
            const {minSeats} = ROOM_GAMES[room.game];
            if (players.length < minSeats) throw new RoomError(`Il faut au moins ${minSeats} joueurs qui acceptent la mise`);
            const users = players.map(m => m.userId!);
            const money: MoneyTable = {id: `${code}-${randomUUID()}`, stake: cave, moves: 0, users, paid: new Set(), hand: 0, queue: Promise.resolve()};
            room.launching = true;
            try {
                const opened = await bank.open(money.id, users, cave);
                if (!opened.ok) {
                    const broke = players.filter(m => opened.broke.includes(m.userId!));
                    for (const m of broke) m.stake = null;
                    touch(room);
                    throw new RoomError(`Pas assez de crédits pour jouer : ${broke.map(m => m.name).join(", ")}`);
                }
                // quelqu'un est parti pendant ce temps : tout le monde est remboursé
                if (rooms.get(code) !== room || !players.every(m => room.members.includes(m) && m.stake === cave)) {
                    users.forEach((_, seat) => payOut(money, seat, cave));
                    throw new RoomError("Un joueur vient de partir, relance la partie");
                }
            } finally {
                room.launching = false;
            }
            room.seats = players.map(m => m.id);
            room.money = money;
            begin(room);
        },

        // Chef : lancer la partie ; les premiers arrivés prennent les places
        start(code: string, token: string | null) {
            const room = find(code);
            host(room, token);
            if (room.phase !== "lobby") throw new RoomError("La partie est déjà lancée");
            if (moneyCave(room) !== null) throw new RoomError("Cette partie se joue pour des crédits");
            const game = ROOM_GAMES[room.game] as SeatGame<unknown>;
            fillSeats(room);
            if (room.seats.length < game.minSeats) throw new RoomError(`Il faut au moins ${game.minSeats} joueurs pour lancer la partie`);
            begin(room);
        },

        // Chef, au salon d'attente : le spectateur `spectatorId` prend la place du joueur `playerId`
        swap(code: string, token: string | null, playerId: unknown, spectatorId: unknown) {
            const room = find(code);
            host(room, token);
            if (room.phase !== "lobby") throw new RoomError("Reviens au salon d'attente pour changer les joueurs");
            if (room.launching) throw new RoomError("La partie se lance");
            const seat = room.seats.indexOf(playerId as string);
            const spectator = room.members.find(m => m.id === spectatorId);
            if (seat < 0 || !spectator || room.seats.includes(spectator.id)) throw new RoomError("Échange impossible");
            room.members.find(m => m.id === playerId)!.stake = null;
            room.seats[seat] = spectator.id;
            touch(room);
        },

        // Chef : retour au salon d'attente (la manche en cours ne compte pas ; poker : à la fin de la main)
        lobby(code: string, token: string | null) {
            const room = find(code);
            host(room, token);
            if (room.phase === "lobby") return;
            const table = tableOf(room);
            if (!table && room.money) throw new RoomError("Des crédits sont en jeu : finis la partie, ou quitte le salon en laissant ta mise");
            if (table) advance(room, table.close(room.state));
            else toLobby(room);
            touch(room);
        },

        // Chef, au salon d'attente : ajouter un robot de niveau `level` (1 à 5)
        addBot(code: string, token: string | null, level: number) {
            const room = find(code);
            host(room, token);
            if (room.phase !== "lobby") throw new RoomError("Reviens au salon d'attente pour ajouter un robot");
            if (room.launching) throw new RoomError("La partie se lance");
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

        // Toutes les quelques secondes : présence (en ligne / hors ligne), absents remplacés, salons abandonnés fermés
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
                // absents : remplacés seulement si un humain est encore là pour jouer ou regarder
                const present = room.members.find(m => m.bot === null && m.online);
                for (const m of room.members) {
                    if (m.bot !== null) continue;
                    const replaced = present !== undefined && t - m.lastSeen >= ABSENT_MS;
                    if (replaced !== m.replaced) {
                        m.replaced = replaced;
                        changed = true;
                    }
                }
                if (present && room.members.find(m => m.id === room.hostId)?.replaced) {
                    room.absentHost ??= room.hostId;
                    room.hostId = present.id;
                    changed = true;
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
            room.absentHost = null;
            if (room.hostId === member.id) return;
            room.hostId = member.id;
            touch(room);
        },

        // Parties en cours avec au moins un humain connecté
        playing: () => [...rooms.values()].filter(r => r.phase === "playing" && r.members.some(m => m.bot === null && m.online)).length,

        // Pour les tests : crédits de la table en cours écrits en base
        settled: (code: string): Promise<void> => rooms.get(code)?.money?.queue ?? Promise.resolve(),

        // Pour les tests et les statistiques
        size: () => rooms.size,
    };
}

export type Rooms = ReturnType<typeof createRooms>;

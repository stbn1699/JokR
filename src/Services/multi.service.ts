import {api} from "../api/api.ts";

/**
 * Onglet Multijoueur : salons à code (voir backend/src/routes/Multi.routes.ts).
 * Le jeton de chaque salon rejoint est gardé dans le navigateur (localStorage) et envoyé dans `X-Room-Token`.
 * Le pseudo d'invité est aussi retenu pour la prochaine fois.
 */

export type RoomGameCode = "morpion" | "ultime" | "quatre" | "yams" | "chromo" | "billard" | "foot" | "poker";

// bot : niveau du robot (1 à 5), null pour un humain
// staked : a accepté la cave ou la mise de la prochaine partie
// replaced : absent, un robot joue à sa place en attendant son retour
// dice, marks, discs : dés (Yams), signes (morpion) et jetons (quatre en ligne) choisis, null : les classiques
export type RoomMember = {
    id: string; name: string; avatar: string | null; account: boolean; online: boolean; replaced: boolean; staked: boolean; seat: number | null; bot: number | null; dice: string | null; marks: string | null; discs: string | null;
};

// Dernière partie finie : classement (du premier au dernier, ex æquo possibles), membres présents à la fin, plateau final
export type RoomResult<S = unknown> = {
    id: number;
    game: RoomGameCode;
    // seat : place pendant la partie ; points : total dans les jeux à score (Yams), null sinon
    players: { id: string; name: string; avatar: string | null; seat: number; rank: number; points: number | null; credits: number | null; marks: string | null; discs: string | null }[];
    audience: string[];
    // mise en crédits de chacun (null : rien en jeu ; `credits` : gagnés ou perdus), et joueur parti qui a mis fin à la partie
    bet: number | null;
    forfeit: string | null;
    // match en plusieurs victoires ou course aux points : `points` en est le total (null : une seule partie)
    series: { unit: "wins" | "points"; target: number } | null;
    state: S;
};

export type RoomView<S = unknown> = {
    code: string;
    game: RoomGameCode;
    // salon d'attente (le chef choisit le jeu et lance) ou partie en cours
    phase: "lobby" | "playing";
    // places du jeu choisi (nombre de joueurs maximum), et nombre de joueurs pour lancer
    capacity: number;
    minPlayers: number;
    version: number;
    you: string | null;
    hostId: string;
    members: RoomMember[];
    // joueurs sélectionnés (salon d'attente) ou à leur place (partie), dans l'ordre des places
    seats: string[];
    state: S | null;
    round: number;
    scores: Record<string, number>;
    draws: number;
    result: RoomResult<S> | null;
    // réglages du jeu choisi (backend/src/utils/gameSettings.ts)
    settings: Record<string, string>;
    // série en cours : total de chaque place ; between : la partie suivante va commencer ; won : places gagnantes de la dernière
    series: { unit: "wins" | "points"; target: number; tally: number[]; games: number; between: boolean; won: number[] } | null;
    // poker et parties avec une mise : joueurs partis dont la place reste, et minuterie (temps restant à l'envoi, durée totale, en ms)
    gone: { id: string; name: string; avatar: string | null }[];
    clock: { left: number; ms: number } | null;
    // mise de chacun dans la partie en cours, hors poker (null : rien en jeu)
    bet: number | null;
};

// Salon vu par l'administrateur (liste : sans la partie). lastSeen : dernières nouvelles du membre (ms) ;
// emptyClosesAt : fermeture prévue faute d'humain connecté (null : quelqu'un est là)
export type AdminRoomSummary = Pick<RoomView, "code" | "game" | "phase" | "hostId" | "seats" | "round"> & {
    members: (RoomMember & { lastSeen: number })[];
    createdAt: number;
    updatedAt: number;
    emptyClosesAt: number | null;
};

export type AdminRoomView<S = unknown> = Omit<RoomView<S>, keyof AdminRoomSummary> & AdminRoomSummary;

const TOKENS_KEY = "multiRooms";
const NAME_KEY = "multiGuestName";

function readTokens(): Record<string, string> {
    try {
        const raw = JSON.parse(localStorage.getItem(TOKENS_KEY) ?? "{}") as unknown;
        return raw && typeof raw === "object" ? raw as Record<string, string> : {};
    } catch {
        return {};
    }
}

function writeTokens(tokens: Record<string, string>) {
    try {
        // on ne garde que les 20 derniers salons
        const entries = Object.entries(tokens).slice(-20);
        localStorage.setItem(TOKENS_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
        // stockage indisponible : le salon sera perdu en rechargeant la page
    }
}

export const roomToken = (code: string): string | null => readTokens()[code] ?? null;

function saveToken(code: string, token: string) {
    const tokens = readTokens();
    delete tokens[code];
    writeTokens({...tokens, [code]: token});
}

export function forgetRoom(code: string) {
    const tokens = readTokens();
    delete tokens[code];
    writeTokens(tokens);
}

export function savedGuestName(): string {
    try {
        return localStorage.getItem(NAME_KEY) ?? "";
    } catch {
        return "";
    }
}

function rememberGuestName(name: string | undefined) {
    if (!name) return;
    try {
        localStorage.setItem(NAME_KEY, name);
    } catch {
        // pas grave
    }
}

const json = (body: unknown) => ({body: JSON.stringify(body), headers: {"Content-Type": "application/json"}});

const tokenHeader = (code: string): Record<string, string> => {
    const token = roomToken(code);
    return token ? {"X-Room-Token": token} : {};
};

function post(code: string, action: string, body: unknown = {}): Promise<void> {
    const {headers, ...rest} = json(body);
    return api<void>(`/multi/rooms/${code}/${action}`, {method: "POST", ...rest, headers: {...headers, ...tokenHeader(code)}});
}

export const multiService = {
    // Nouveau salon, `game` présélectionné ; `name` : pseudo d'un invité (ignoré pour un joueur connecté)
    async create(game: RoomGameCode, name?: string): Promise<string> {
        const {code, token} = await api<{ code: string; token: string }>("/multi/rooms", {method: "POST", ...json({game, name})});
        saveToken(code, token);
        rememberGuestName(name);
        return code;
    },

    async join(code: string, name?: string): Promise<void> {
        const {headers, ...rest} = json({name});
        const {token} = await api<{ token: string }>(`/multi/rooms/${code}/join`, {method: "POST", ...rest, headers: {...headers, ...tokenHeader(code)}});
        saveToken(code, token);
        rememberGuestName(name);
    },

    // `since` : attend une version plus récente (attente longue côté serveur)
    room<S>(code: string, since: number | null, signal?: AbortSignal): Promise<RoomView<S>> {
        return api<RoomView<S>>(`/multi/rooms/${code}${since === null ? "" : `?v=${since}`}`, {headers: tokenHeader(code)}, signal);
    },

    // chef du salon
    choose: (code: string, game: RoomGameCode) => post(code, "game", {game}),
    configure: (code: string, settings: Record<string, string>) => post(code, "settings", {settings}),
    start: (code: string) => post(code, "start"),
    // partie pour des crédits : accepter la cave ou la mise affichée (null : changer d'avis)
    stake: (code: string, cave: number | null) => post(code, "stake", {cave}),
    toLobby: (code: string) => post(code, "lobby"),
    swap: (code: string, player: string, spectator: string) => post(code, "swap", {player, spectator}),
    addBot: (code: string, level: number) => post(code, "bots", {level}),
    removeBot: (code: string, botId: string) => post(code, `bots/${botId}/remove`),

    play: (code: string, move: unknown) => post(code, "play", {move}),

    async leave(code: string): Promise<void> {
        try {
            await post(code, "leave");
        } finally {
            forgetRoom(code);
        }
    },
};

// Administrateur : salons ouverts, partie regardée sans être membre (personne ne le voit), actions de modération
const adminPost = (code: string, action: string) => api<void>(`/multi/admin/rooms/${code}/${action}`, {method: "POST"});

export const multiAdminService = {
    list: (signal?: AbortSignal) => api<AdminRoomSummary[]>("/multi/admin/rooms", {}, signal),
    // `since` : attend une version plus récente (attente longue, comme pour les joueurs)
    room: <S>(code: string, since: number | null, signal?: AbortSignal) =>
        api<AdminRoomView<S>>(`/multi/admin/rooms/${code}${since === null ? "" : `?v=${since}`}`, {}, signal),
    close: (code: string) => adminPost(code, "close"),
    toLobby: (code: string) => adminPost(code, "lobby"),
    kick: (code: string, memberId: string) => adminPost(code, `members/${memberId}/kick`),
    makeHost: (code: string, memberId: string) => adminPost(code, `members/${memberId}/host`),
};

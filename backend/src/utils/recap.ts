import {previousDailyDate} from "./dailyDate.js";

/*
 * Récap de l'année (/recap) : l'année du joueur en cartes à jouer, la dernière est son Joker.
 * Règles seulement (dates, cartes montrées ou non, Jokers), communes au serveur et au site ; les chiffres viennent de
 * repository/Recap.repository.ts.
 *
 * Seule l'année RECAP_YEAR compte, du 1er janvier au 31 décembre à minuit, heure de Paris : ce qui est joué ensuite
 * n'entre jamais dans le récap, même s'il est ouvert en janvier.
 * Année suivante : changer RECAP_YEAR, RECAP_DATA_START (début des chiffres montrés) et RECAP_OUTAGE, et revoir la carte
 * des jours (elle montre les mois depuis RECAP_DATA_START).
 */
export const RECAP_YEAR = 2026;

// Premier jour où JokR a gardé l'historique des parties
export const RECAP_DATA_START = "2026-11-01";
export const RECAP_START = `${RECAP_YEAR}-01-01`;
export const RECAP_LAST_DAY = `${RECAP_YEAR}-12-31`;
// Premier jour d'après, à minuit : ouverture du récap, et fin (non comprise) des parties comptées
export const RECAP_OPENING = `${RECAP_YEAR + 1}-01-01`;

// jokr.in en panne (depuis le 21 au soir) : un jour manqué pendant ces jours-là ne casse pas la série (comme les flammes)
export const RECAP_OUTAGE = {from: "2026-12-21", to: "2026-12-31"};

// Cadeau de la dernière carte, une seule fois par joueur
export const RECAP_GIFT = RECAP_YEAR;

// Dates AAAA-MM-JJ, heure de Paris
export const recapOpen = (date: string): boolean => date >= RECAP_OPENING;
// Carte en tête des pages de jeux et popup : jusqu'au 10 janvier compris
export const recapPromoted = (date: string): boolean => recapOpen(date) && date <= `${RECAP_YEAR + 1}-01-10`;
// Entrée du menu du compte, et notification : jusqu'à la fin de janvier (la page, elle, reste ouverte)
export const recapInMenu = (date: string): boolean => recapOpen(date) && date <= `${RECAP_YEAR + 1}-01-31`;

// Plus longue série : nombre de jours joués, premier et dernier
export type RecapStreak = { length: number; from: string; to: string };
export type RecapGame = { code: string; name: string; count: number };
export type RecapBestDaily = { code: string; name: string; date: string; durationMs: number; rank: number; total: number };

export type RecapJokerId = "minuit" | "aube" | "metronome" | "eclair" | "fidele" | "explorateur" | "grimpeur" | "savant"
    | "flambeur" | "complice" | "curieux";

export type Recap = {
    year: number;
    username: string;
    // jour de l'inscription
    joined: string;
    // false : n'a pas joué de l'année (le récap se réduit à la carte de tous les joueurs)
    played: boolean;
    // grilles réussies ; games : les 5 jeux les plus joués, gamesCount : nombre de jeux différents
    grids: { count: number; durationMs: number; games: RecapGame[]; gamesCount: number };
    // jours joués et plus longue série ; hour : heure préférée (0 à 23), null sans grille
    days: { played: string[]; streak: RecapStreak; hour: number | null } | null;
    daily: { done: number; podiums: number; wins: number; best: RecapBestDaily | null } | null;
    // plus gros gain net en une partie ; game : plinko, slots, roulette, blackjack, poker ou keno
    chance: { game: string; gain: number; date: string } | null;
    quizz: { answers: number; percent: number; topic: string | null } | null;
    duel: { username: string; avatar: string; level: number; wins: number; losses: number; draws: number } | null;
    // grilles réussies par tous les joueurs
    everyone: { grids: number };
    joker: RecapJokerId;
};

// ---------- Cartes montrées seulement si elles ont quelque chose à raconter
export const RECAP_MIN = {days: 5, dailies: 3, bets: 20, answers: 30, topicAnswers: 10, duels: 3} as const;

const nextDate = (date: string): string => {
    const d = new Date(`${date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
};

const inOutage = (date: string) => date >= RECAP_OUTAGE.from && date <= RECAP_OUTAGE.to;

// Plus longue série de jours joués ; un jour manqué pendant la panne ne compte pas, mais ne casse rien
export function longestStreak(played: string[]): RecapStreak {
    let best: RecapStreak = {length: 0, from: "", to: ""};
    let current = 0, from = "";
    let last: string | null = null;
    for (const date of [...new Set(played)].sort()) {
        let before = previousDailyDate(date);
        while (before !== last && inOutage(before)) before = previousDailyDate(before);
        if (before === last) current++;
        else [current, from] = [1, date];
        if (current > best.length) best = {length: current, from, to: date};
        last = date;
    }
    return best;
}

// Jours où le joueur aurait pu jouer, de `from` au 31 décembre compris, sans les jours de panne où il n'a pas joué
export function possibleDays(from: string, played: string[]): number {
    const days = new Set(played);
    let n = 0;
    for (let d = from; d <= RECAP_LAST_DAY; d = nextDate(d)) if (!inOutage(d) || days.has(d)) n++;
    return n;
}

// Heure la plus jouée ; hours : nombre de grilles par heure (0 à 23)
export function favouriteHour(hours: number[]): number | null {
    const max = Math.max(0, ...hours);
    return max === 0 ? null : hours.indexOf(max);
}

/*
 * Plus beau coup aux défis : celui où le plus de joueurs ont terminé derrière lui, puis la meilleure place, puis le
 * temps le plus court. null s'il n'a jamais battu personne.
 */
export function bestDaily<T extends { rank: number; total: number; durationMs: number }>(results: T[]): T | null {
    const beaten = (r: T) => r.total - r.rank;
    const [best] = [...results].sort((a, b) => beaten(b) - beaten(a) || a.rank - b.rank || a.durationMs - b.durationMs);
    return best && beaten(best) > 0 ? best : null;
}

// ---------- Jokers
export type JokerFacts = {
    // grilles réussies, par heure (0 à 23)
    hours: number[];
    grids: number;
    // grilles sur le jeu le plus joué, et nombre de jeux différents
    topGame: number;
    games: number;
    playedDays: number;
    possibleDays: number;
    dailies: number;
    dailyWins: number;
    levels: number;
    answers: number;
    correct: number;
    bets: number;
    friendChallenges: number;
};

const part = (n: number, total: number, min = 1) => (total >= min ? n / total : 0);

/*
 * Joker du joueur : chaque Joker a un seuil, on prend celui que le joueur dépasse le plus (valeur ÷ seuil), sinon le
 * Joker curieux. Les seuils ne regardent que ses propres parties : pas besoin de comparer les joueurs entre eux.
 */
export function recapJoker(f: JokerFacts): RecapJokerId {
    const between = (from: number, to: number) => f.hours.slice(from, to).reduce((a, b) => a + b, 0);
    const scores: [RecapJokerId, number][] = [
        ["minuit", part(between(22, 24) + between(0, 5), f.grids, 5) / 0.35],
        ["aube", part(between(5, 9), f.grids, 5) / 0.3],
        ["metronome", part(f.playedDays, f.possibleDays, 10) / 0.6],
        ["eclair", part(f.dailyWins, f.dailies, 10) / 0.2],
        ["fidele", part(f.topGame, f.grids, 20) / 0.5],
        ["explorateur", f.games / 12],
        ["grimpeur", f.levels / 100],
        ["savant", f.answers >= 200 ? f.correct / f.answers / 0.7 : 0],
        ["flambeur", f.bets / 300],
        ["complice", f.friendChallenges / 10],
    ];
    const [best] = scores.sort((a, b) => b[1] - a[1]);
    return best && best[1] >= 1 ? best[0] : "curieux";
}

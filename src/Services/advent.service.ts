import {api} from "../api/api.ts";

// Adresse de la page (elle reste ouverte après l'événement)
export const ADVENT_PATH = "/calendrieravent2026";

// Date du jour à Paris (AAAA-MM-JJ), comme le serveur : le calendrier change de jour à minuit, heure de Paris
export const parisDate = (now: Date = new Date()): string =>
    new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit"}).format(now);

/*
 * Calendrier de l'avent (voir backend/src/utils/advent.ts et backend/src/routes/Advent.routes.ts).
 */

// Ce qu'une case ouverte a donné (item : objet de Noël, null si la case n'en donne pas ou s'il était déjà à toi)
export interface AdventGift {
    credits: number;
    xp: number;
    item: string | null;
}

export interface AdventStatus {
    year: number;
    // décembre 2026 : les cases s'ouvrent
    active: boolean;
    // après le 31 décembre 2026 : la page montre encore les cases ouvertes
    ended: boolean;
    // du 1er au 25 décembre : bouton dans le header
    promoted: boolean;
    // cases ouvrables aujourd'hui (0 hors de décembre, puis le jour du mois jusqu'au 24)
    unlocked: number;
    // administrateur : toutes les cases s'ouvrent, quel que soit le jour
    admin: boolean;
    // minuit (heure de Paris) : prochaine case
    nextAt: number;
    opened: (AdventGift & { day: number })[];
}

export interface AdventOpening {
    day: number;
    gift: AdventGift;
    // solde, niveau et XP après la case (null en mode admin : rien n'est donné)
    credits: number;
    level: number | null;
    xp: number | null;
}

// Envoyé sur window après l'ouverture d'une case : le header relit le calendrier (point sur l'icône)
export const ADVENT_OPENED_EVENT = "jokr:advent-opened";

export const adventService = {
    status(signal?: AbortSignal): Promise<AdventStatus> {
        return api<AdventStatus>("/advent", {method: "GET"}, signal);
    },

    async open(day: number): Promise<AdventOpening> {
        const opening = await api<AdventOpening>(`/advent/${day}`, {method: "POST"});
        window.dispatchEvent(new Event(ADVENT_OPENED_EVENT));
        return opening;
    },

    // Administrateurs : referme toutes leurs cases de l'année
    async reset(): Promise<number> {
        const {closed} = await api<{ closed: number }>("/advent", {method: "DELETE"});
        window.dispatchEvent(new Event(ADVENT_OPENED_EVENT));
        return closed;
    },
};

// Case du jour pas encore ouverte (point sur l'icône du header) : une case ouvrable qui ne l'est pas encore
export const adventPending = (status: AdventStatus): boolean =>
    Array.from({length: status.unlocked}, (_, i) => i + 1).some(day => !status.opened.some(o => o.day === day));

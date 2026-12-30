import type {Recap} from "../../../backend/src/utils/recap.ts";
import {RECAP_DATA_START, RECAP_LAST_DAY, RECAP_OUTAGE} from "../../../backend/src/utils/recap.ts";

/*
 * Textes et petits calculs d'affichage du récap (sans React, pour être testés).
 */

export const fr = (n: number) => n.toLocaleString("fr-FR");
export const plural = (n: number, one: string, many = `${one}s`) => (n > 1 ? many : one);

// « 1er novembre », « 13 décembre » (date AAAA-MM-JJ)
export function dayMonth(date: string): string {
    const month = new Date(`${date}T12:00:00Z`).toLocaleDateString("fr-FR", {month: "long", timeZone: "UTC"});
    const day = Number(date.slice(8));
    return `${day === 1 ? "1er" : day} ${month}`;
}

// Temps de réflexion total : « 19 h 42 », « 52 minutes »
export function thinkingTime(ms: number): string {
    const minutes = Math.round(ms / 60_000);
    if (minutes < 1) return "moins d'une minute";
    if (minutes < 60) return `${minutes} ${plural(minutes, "minute")}`;
    const rest = minutes % 60;
    return rest ? `${fr(Math.floor(minutes / 60))} h ${String(rest).padStart(2, "0")}` : `${fr(minutes / 60)} h`;
}

const CASINO: Record<string, string> = {
    plinko: "au Plinko", slots: "aux machines à sous", roulette: "à la roulette", blackjack: "au blackjack", poker: "au poker", keno: "au keno",
};
export const casinoAt = (game: string) => CASINO[game] ?? "au Hasard";

// Part du joueur dans toutes les grilles : une sur combien (null : aucune grille, ou aucun total)
export const oneIn = (mine: number, all: number): number | null => (mine > 0 && all > 0 ? Math.max(1, Math.round(all / mine)) : null);

export type CalendarDay = { date: string; state: "none" | "played" | "streak" | "outage" };
export type CalendarMonth = { name: string; blanks: number; days: CalendarDay[] };

// Calendrier de la carte des jours : chaque mois depuis RECAP_DATA_START, semaines qui commencent le lundi
export function recapCalendar(recap: Pick<Recap, "days" | "joined">): CalendarMonth[] {
    const played = new Set(recap.days?.played);
    const streak = recap.days?.streak;
    const months: CalendarMonth[] = [];
    for (let d = new Date(`${RECAP_DATA_START}T12:00:00Z`); ; d.setUTCDate(d.getUTCDate() + 1)) {
        const date = d.toISOString().slice(0, 10);
        if (date > RECAP_LAST_DAY) return months;
        if (d.getUTCDate() === 1) {
            months.push({name: d.toLocaleDateString("fr-FR", {month: "long", timeZone: "UTC"}), blanks: (d.getUTCDay() + 6) % 7, days: []});
        }
        const state = played.has(date) ? (streak && streak.length > 1 && date >= streak.from && date <= streak.to ? "streak" : "played")
            : date >= RECAP_OUTAGE.from && date <= RECAP_OUTAGE.to && date >= recap.joined ? "outage" : "none";
        months[months.length - 1]!.days.push({date, state});
    }
}

// Quatre chiffres au plus sous le Joker (page et image partagée) ; jamais le nom d'un·e ami·e
export function jokerStats(recap: Recap): { value: string; label: string }[] {
    const {grids, days, daily, quizz} = recap;
    const best = grids.games[0];
    return [
        ...grids.count > 0 ? [{value: fr(grids.count), label: plural(grids.count, "grille réussie", "grilles réussies")}] : [],
        ...best ? [{value: best.name, label: "jeu préféré"}] : [],
        ...days && days.streak.length > 1 ? [{value: `${days.streak.length} jours`, label: "plus longue série"}] : [],
        ...daily && daily.wins > 0 ? [{value: fr(daily.wins), label: plural(daily.wins, "défi gagné", "défis gagnés")}]
            : quizz ? [{value: `${quizz.percent} %`, label: "de réussite au Quizz"}]
                : grids.gamesCount > 1 ? [{value: fr(grids.gamesCount), label: "jeux essayés"}] : [],
    ].slice(0, 4);
}

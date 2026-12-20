import {useEffect, useState} from "react";
import {dailyService} from "../../Services/daily.service.ts";
import type {DailyResult, DailyStart} from "../../Models/daily.model.ts";
import {loadGame, clearSavedGame} from "./savedGame.ts";

/*
 * Jour du défi sauvegardé dans le navigateur, à côté de la partie : une partie commencée la veille
 * (encore gardée par le serveur) ne doit pas être reprise à la place du défi du jour.
 */
const dayKey = (saveKey: string) => `jokr:daily-date:${saveKey}`;

function savedDay(saveKey: string): string | null {
    try {
        return localStorage.getItem(dayKey(saveKey));
    } catch {
        return null;
    }
}

function rememberDay(saveKey: string, date: string) {
    try {
        localStorage.setItem(dayKey(saveKey), date);
    } catch {
        // stockage indisponible : la partie ne sera simplement pas reprise
    }
}

/**
 * Défi du jour : au chargement de la page,
 * - reprend le défi déjà commencé aujourd'hui (sauvegardé dans le navigateur et encore connu du serveur),
 * - sinon commence le défi du jour, ou retrouve la partie que le joueur a commencée sur un autre appareil (même temps),
 * - ou signale qu'il est déjà réussi aujourd'hui (`done`).
 * `onLoad` reçoit la grille de départ, la sauvegarde (saisies) et le temps déjà écoulé.
 * `start` permet de charger autre chose que le défi du jour (ex. rejouer un jour passé).
 * Pendant le chargement, `loading` est vrai et `loadingSize` donne la taille de la grille du jour quand
 * elle est connue (liste des défis du jour, demandée en parallèle) : de quoi afficher une grille vide.
 */
export function useDailyGame<Saved extends { gameId: string }, Grid>(options: {
    enabled: boolean;
    gameCode: string;
    saveKey: string;
    fetchStatus: (gameId: string) => Promise<{ grid: Grid; elapsedMs: number }>;
    emptySave: (gameId: string) => Saved;
    onLoad: (grid: Grid, saved: Saved, elapsedMs: number) => void;
    start?: () => Promise<DailyStart<Grid>>;
}) {
    const [date, setDate] = useState<string | null>(null);
    const [done, setDone] = useState<DailyResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(options.enabled);
    const [loadingSize, setLoadingSize] = useState<number | null>(null);

    useEffect(() => {
        if (!options.enabled) return;
        let cancelled = false;

        // Jour du défi et taille de la grille du jour (pas pour un jour passé rejoué)
        const overview = options.start ? null : dailyService.overview();
        overview?.then(o => {
            const size = o.games.find(g => g.code === options.gameCode)?.size;
            if (!cancelled && size) setLoadingSize(size);
        }).catch(() => undefined);

        const start = async () => {
            // Défi déjà commencé sur ce navigateur ? (pour le défi du jour : seulement s'il date d'aujourd'hui)
            const stored = loadGame<Saved>(options.saveKey);
            let saved = stored;
            if (saved && overview) {
                const today = await overview.then(o => o.date).catch(() => null);
                if (!today || savedDay(options.saveKey) !== today) saved = null;
            }
            if (saved) {
                try {
                    const status = await options.fetchStatus(saved.gameId);
                    if (!cancelled) options.onLoad(status.grid, saved, status.elapsedMs);
                    return;
                } catch {
                    // partie terminée, ou d'un autre joueur : le serveur dit laquelle jouer
                }
            }

            const started = options.start ? await options.start() : await dailyService.start<Grid>(options.gameCode);
            if (cancelled) return;
            setDate(started.date);
            if (!options.start) rememberDay(options.saveKey, started.date);
            if (started.alreadyDone) {
                clearSavedGame(options.saveKey);
                setDone(started.result);
                return;
            }
            // Même partie que la sauvegarde : les saisies sont gardées
            const save = stored?.gameId === started.gameId ? stored : options.emptySave(started.gameId);
            options.onLoad(started.grid, save, started.elapsedMs);
        };

        start()
            .catch((err: Error) => {
                if (!cancelled) setError(err.message || "Impossible de charger le défi du jour.");
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
        // Une seule fois, à l'ouverture de la page
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [options.enabled]);

    return {date, done, error, loading, loadingSize: loading ? loadingSize : null};
}

import {useCallback, useEffect, useState} from "react";
import {ApiError} from "../../api/api.ts";
import {multiService, type RoomView} from "../../Services/multi.service.ts";

/**
 * Salon en direct : premier chargement, puis attente longue de chaque nouvelle version (le serveur répond dès qu'un
 * joueur arrive, joue ou s'en va, ou au bout de 25 s). Coupure réseau : on réessaie toutes les 2 s.
 * `closed` : le salon n'existe pas (ou plus). `refresh` relance le chargement (après être entré dans le salon).
 */
export function useRoom<S>(code: string) {
    return useLiveRoom<RoomView<S>>(code, multiService.room<S>);
}

// Même chose avec une autre façon de charger le salon (`load` : une fonction stable, ex. celle de l'administrateur)
export function useLiveRoom<R extends { version: number }>(
    code: string,
    load: (code: string, since: number | null, signal: AbortSignal) => Promise<R>,
) {
    const [room, setRoom] = useState<R | null>(null);
    const [closed, setClosed] = useState<string | null>(null);
    const [offline, setOffline] = useState(false);
    const [reloads, setReloads] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        const {signal} = controller;
        void (async () => {
            let since: number | null = null;
            while (!signal.aborted) {
                try {
                    const next: R = await load(code, since, signal);
                    since = next.version;
                    setRoom(next);
                    setClosed(null);
                    setOffline(false);
                } catch (err) {
                    if (signal.aborted) return;
                    if (err instanceof ApiError && err.status === 404) {
                        setClosed(err.message);
                        return;
                    }
                    setOffline(true);
                    await new Promise(r => setTimeout(r, 2000));
                }
            }
        })();
        return () => controller.abort();
    }, [code, reloads, load]);

    const refresh = useCallback(() => setReloads(n => n + 1), []);
    return {room, closed, offline, refresh};
}

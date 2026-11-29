import {useCallback, useEffect, useState} from "react";
import {ApiError} from "../../api/api.ts";
import {multiService, type RoomView} from "../../Services/multi.service.ts";

/**
 * Salon en direct : premier chargement, puis attente longue de chaque nouvelle version (le serveur répond dès qu'un
 * joueur arrive, joue ou s'en va, ou au bout de 25 s). Coupure réseau : on réessaie toutes les 2 s.
 * `closed` : le salon n'existe pas (ou plus). `refresh` relance le chargement (après être entré dans le salon).
 */
export function useRoom<S>(code: string) {
    const [room, setRoom] = useState<RoomView<S> | null>(null);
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
                    const next: RoomView<S> = await multiService.room<S>(code, since, signal);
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
    }, [code, reloads]);

    const refresh = useCallback(() => setReloads(n => n + 1), []);
    return {room, closed, offline, refresh};
}

import {type Dispatch, type RefObject, type SetStateAction, useEffect} from "react";
import {api, ApiError} from "../../api/api.ts";
import type {Clock} from "./useGameFlow.ts";

const BEAT_MS = 15_000;
// Écart toléré entre le chrono affiché et celui du serveur
const DRIFT_MS = 1000;

// Signal du chrono au serveur ; keepalive : envoyé même si la page se ferme
const signal = (gameId: string, playing: boolean) => api<{ elapsedMs: number }>(`/puzzles/${encodeURIComponent(gameId)}/clock`, {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({playing}), keepalive: true,
});

/**
 * Chrono tenu par le serveur (voir backend/src/services/PuzzleStore.ts) : la page se signale toutes les 15 s tant que la
 * partie est à l'écran, et prévient quand le joueur la quitte (autre page, autre onglet, téléphone verrouillé) ; le temps
 * s'arrête alors, ici comme sur le serveur. Le chrono affiché se recale sur celui du serveur.
 * - playing : une partie est en cours ; gameId() : son identifiant ; over : passe à vrai quand elle est finie
 */
export function useServerClock(playing: boolean, gameId: () => string | null, over: RefObject<boolean>, setClock: Dispatch<SetStateAction<Clock>>) {
    useEffect(() => {
        if (!playing) return;
        let last = 0;
        let unmounted = false;
        let hiddenAt: number | null = null;

        const beat = () => {
            const id = gameId();
            if (!id || over.current || hiddenAt !== null) return;
            const request = ++last;
            const sentAt = Date.now();
            signal(id, true).then(({elapsedMs}) => {
                if (unmounted || request !== last || hiddenAt !== null) return;
                // le temps du serveur date du milieu de l'aller-retour
                const startedAt = (sentAt + Date.now()) / 2 - elapsedMs;
                setClock(c => (c.startedAt !== null && c.finalMs === null && Math.abs(c.startedAt - startedAt) > DRIFT_MS ? {...c, startedAt} : c));
            }).catch((err: unknown) => {
                // partie terminée ou oubliée : plus rien à compter
                if (err instanceof ApiError && err.status === 404 && !unmounted) over.current = true;
            });
        };
        const pause = () => {
            const id = gameId();
            if (id && !over.current) signal(id, false).catch(() => undefined);
        };
        const leave = () => {
            if (hiddenAt !== null) return;
            pause();
            hiddenAt = Date.now();
        };
        const comeBack = () => {
            if (hiddenAt === null) return;
            const away = Date.now() - hiddenAt;
            hiddenAt = null;
            setClock(c => (c.startedAt !== null && c.finalMs === null ? {...c, startedAt: c.startedAt + away} : c));
            beat();
        };
        const onVisibility = () => (document.hidden ? leave() : comeBack());

        if (document.hidden) leave();
        else beat();
        const timer = window.setInterval(beat, BEAT_MS);
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pagehide", leave);
        window.addEventListener("pageshow", onVisibility);
        return () => {
            unmounted = true;
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("pagehide", leave);
            window.removeEventListener("pageshow", onVisibility);
            if (hiddenAt === null) pause();
        };
        // Un chrono par partie : gameId et over sont lus au moment de chaque signal
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playing]);
}

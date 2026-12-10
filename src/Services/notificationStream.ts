/**
 * Flux en direct des notifications (GET /notifications/stream, Server-Sent Events) : `onNotification` est appelée
 * à chaque nouvelle notification du joueur connecté. Lu avec fetch plutôt qu'EventSource, qui ne sait pas envoyer
 * le token. Après une coupure, la connexion reprend toute seule (de plus en plus espacée) et `onNotification` est
 * appelée une fois pour rattraper ce qui serait arrivé entre-temps. Renvoie de quoi fermer le flux.
 */

const RETRY_MIN_MS = 2000;
const RETRY_MAX_MS = 60_000;

export function watchNotifications(onNotification: () => void): () => void {
    const controller = new AbortController();
    let retryMs = RETRY_MIN_MS;
    let retry: number | undefined;
    let connectedOnce = false;

    const read = async () => {
        const token = localStorage.getItem("auth_token");
        if (!token) return "stop";
        const res = await fetch(`${import.meta.env.VITE_API_URL}/notifications/stream`, {
            headers: {Accept: "text/event-stream", Authorization: `Bearer ${token}`},
            cache: "no-store",
            signal: controller.signal,
        });
        // Session expirée : la cloche classique (api.ts) s'en charge, inutile d'insister
        if (res.status === 401) return "stop";
        if (!res.ok || !res.body) throw new Error(`flux refusé (${res.status})`);

        if (connectedOnce) onNotification();
        connectedOnce = true;
        retryMs = RETRY_MIN_MS;

        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
            const {value, done} = await reader.read();
            if (done) return;
            buffer += value;
            const events = buffer.split(/\r?\n\r?\n/);
            buffer = events.pop() ?? "";
            if (events.some(e => e.split(/\r?\n/).includes("event: notification"))) onNotification();
        }
    };

    const connect = () => {
        read().then(result => {
            if (result !== "stop") reconnect();
        }, () => reconnect());
    };

    const reconnect = () => {
        if (controller.signal.aborted) return;
        retry = window.setTimeout(connect, retryMs);
        retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
    };

    connect();
    return () => {
        controller.abort();
        window.clearTimeout(retry);
    };
}

import type {Response} from "express";
import type {Pool, PoolClient} from "pg";

/*
 * Notifications en direct : chaque onglet JokR ouvert garde une connexion (Server-Sent Events, GET /notifications/stream).
 * Postgres prévient le serveur à chaque notification ajoutée (NOTIFY jokr_notifications, migration V1_0_83, quelle que
 * soit la requête qui l'a créée) ; le serveur envoie alors « notification » aux onglets du joueur, qui rechargent la cloche.
 * Un commentaire part toutes les 25 secondes pour que les proxys ne coupent pas une connexion silencieuse.
 */

const CHANNEL = "jokr_notifications";
const HEARTBEAT_MS = 25_000;
// Au-delà, la plus ancienne connexion du joueur est fermée (onglets oubliés, abus)
const MAX_PER_USER = 8;
const RECONNECT_MS = 5000;

const clients = new Map<string, Set<Response>>();

function send(res: Response, chunk: string) {
    try {
        res.write(chunk);
    } catch {
        // connexion déjà fermée : retirée à son événement close
    }
}

// Ouvre le flux de cet onglet ; il reste ouvert jusqu'à ce que le navigateur le ferme
export function subscribe(userId: string, res: Response) {
    res.status(200).set({
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        // proxy nginx (reverse proxy du NAS) : envoyer chaque événement tout de suite, sans le garder en tampon
        "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    send(res, ": ok\n\n");

    let set = clients.get(userId);
    if (!set) clients.set(userId, set = new Set());
    if (set.size >= MAX_PER_USER) {
        const oldest = set.values().next().value!;
        set.delete(oldest);
        oldest.end();
    }
    set.add(res);

    res.on("close", () => {
        const current = clients.get(userId);
        current?.delete(res);
        if (current?.size === 0) clients.delete(userId);
    });
}

export function notifyUser(userId: string) {
    clients.get(userId)?.forEach(res => send(res, "event: notification\ndata: {}\n\n"));
}

// Écoute Postgres (connexion dédiée, reprise après une coupure) ; renvoie de quoi tout arrêter (arrêt du serveur)
export function startNotificationStream(pool: Pool) {
    let client: PoolClient | undefined;
    let stopped = false;
    let retry: NodeJS.Timeout | undefined;

    const listen = async () => {
        try {
            const c = await pool.connect();
            client = c;
            c.on("notification", msg => {
                if (msg.channel === CHANNEL && msg.payload) notifyUser(msg.payload);
            });
            c.on("error", err => {
                console.error("Notifications en direct : connexion à Postgres perdue", err.message);
                drop(c, err);
            });
            await c.query(`LISTEN ${CHANNEL}`);
        } catch (err) {
            console.error("Notifications en direct : écoute de Postgres impossible", (err as Error).message);
            if (client) drop(client, err as Error);
            else schedule();
        }
    };

    const drop = (c: PoolClient, err: Error) => {
        if (client !== c) return;
        client = undefined;
        c.removeAllListeners("notification");
        try {
            c.release(err);
        } catch {
            // déjà rendue
        }
        schedule();
    };

    const schedule = () => {
        if (stopped) return;
        retry = setTimeout(() => void listen(), RECONNECT_MS);
        retry.unref();
    };

    const heartbeat = setInterval(() => clients.forEach(set => set.forEach(res => send(res, ": ping\n\n"))), HEARTBEAT_MS);
    heartbeat.unref();

    void listen();

    return () => {
        stopped = true;
        clearTimeout(retry);
        clearInterval(heartbeat);
        // sans ça, server.close() attendrait la fermeture de chaque onglet
        clients.forEach(set => set.forEach(res => res.end()));
        clients.clear();
        const c = client;
        client = undefined;
        c?.release();
    };
}

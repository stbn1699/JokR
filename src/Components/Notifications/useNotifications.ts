import {useCallback, useEffect, useState} from "react";
import {
    type AppNotification,
    type DailyResultsNotification,
    isDailyResults,
    isFriendNotification,
    isWelcome,
    notificationService,
    notificationXp,
    type WelcomeNotification,
} from "../../Services/notification.service.ts";
import {friendsStore} from "../../Services/friends.service.ts";
import {watchNotifications} from "../../Services/notificationStream.ts";

// Nouvelles notifications : annoncées en direct par le serveur tant que l'onglet est visible (flux fermé quand il est
// caché, rouvert en y revenant) ; vérifiées aussi toutes les 2 minutes au cas où le flux serait coupé
const POLL_MS = 2 * 60 * 1000;
// Notifications déjà annoncées par un toast pendant cette visite
const TOASTED_KEY = "jokr:toastedNotifications";

function toasted(): string[] {
    try {
        return JSON.parse(sessionStorage.getItem(TOASTED_KEY) ?? "[]") as string[];
    } catch {
        return [];
    }
}

function rememberToasted(ids: string[]) {
    try {
        sessionStorage.setItem(TOASTED_KEY, JSON.stringify(ids.slice(-50)));
    } catch {
        // stockage indisponible : le toast pourra revenir, sans gravité
    }
}

/**
 * Notifications du joueur connecté (cloche du header).
 * - Rechargées à l'ouverture du site, dès que le serveur annonce une nouvelle notification (flux en direct),
 *   en revenant sur l'onglet, et toutes les 2 minutes par sécurité
 * - `toast` : la plus récente des notifications non lues pas encore annoncées pendant cette visite
 *   (sauf celles qui rapportent de l'XP : elles ont leur propre popup, voir `rewards`)
 * - `rewards` : résultats des défis non vus qui rapportent de l'XP
 * - `welcome` : cadeau de bienvenue pas encore vu (popup à la première connexion)
 * - markAllRead : appelée à l'ouverture du panneau (le compteur retombe à 0)
 */
export function useNotifications(enabled: boolean) {
    const [items, setItems] = useState<AppNotification[]>([]);
    const [unread, setUnread] = useState(0);
    const [toast, setToast] = useState<AppNotification | null>(null);

    const load = useCallback(async () => {
        const list = await notificationService.list();
        setItems(list.items);
        setUnread(list.unread);
        const seen = toasted();
        // pas de toast pour celles qui ont leur popup (XP des défis, bienvenue)
        const fresh = list.items.find(n => n.readAt === null && !seen.includes(n.id) && notificationXp(n) === 0 && !isWelcome(n));
        // Nouvelle demande ou amitié acceptée : les listes d'amis changent
        if (list.items.some(n => isFriendNotification(n) && n.readAt === null)) friendsStore.refresh().catch(() => undefined);
        if (fresh) {
            setToast(fresh);
            rememberToasted([...seen, ...list.items.filter(n => n.readAt === null).map(n => n.id)]);
        }
    }, []);

    useEffect(() => {
        if (!enabled) return;
        const refresh = () => {
            if (!document.hidden) load().catch(() => undefined);
        };
        // Flux en direct, ouvert seulement quand l'onglet est visible
        let closeStream: (() => void) | null = null;
        const syncStream = () => {
            if (document.hidden) {
                closeStream?.();
                closeStream = null;
            } else if (!closeStream) {
                closeStream = watchNotifications(refresh);
            }
        };
        const onVisibility = () => {
            syncStream();
            refresh();
        };
        const first = window.setTimeout(refresh, 0);
        const timer = window.setInterval(refresh, POLL_MS);
        syncStream();
        document.addEventListener("visibilitychange", onVisibility);
        // Notification push reçue pendant que JokR est ouvert : la cloche se met à jour tout de suite
        const onPush = (e: MessageEvent) => {
            if ((e.data as { type?: string } | null)?.type === "jokr:push") refresh();
        };
        navigator.serviceWorker?.addEventListener("message", onPush);
        return () => {
            window.clearTimeout(first);
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisibility);
            closeStream?.();
            navigator.serviceWorker?.removeEventListener("message", onPush);
        };
    }, [enabled, load]);

    const markAllRead = useCallback(() => {
        if (unread === 0) return;
        setUnread(0);
        notificationService.markRead().catch(() => undefined);
    }, [unread]);

    // Seulement certaines (popup des XP fermée : les demandes d'ami restent à voir)
    const markRead = useCallback((ids: string[]) => {
        const marked = items.filter(n => ids.includes(n.id) && n.readAt === null).length;
        if (marked === 0) return;
        setUnread(u => Math.max(0, u - marked));
        notificationService.markRead(ids).catch(() => undefined);
    }, [items]);

    return {
        // Déconnecté : rien (sans attendre le prochain rechargement)
        items: enabled ? items : [],
        rewards: enabled
            ? items.filter((n): n is DailyResultsNotification => isDailyResults(n) && n.readAt === null && notificationXp(n) > 0)
            : [],
        welcome: enabled ? items.find((n): n is WelcomeNotification => isWelcome(n) && n.readAt === null) ?? null : null,
        unread: enabled ? unread : 0,
        toast: enabled ? toast : null,
        closeToast: () => setToast(null),
        markAllRead,
        markRead,
    };
}

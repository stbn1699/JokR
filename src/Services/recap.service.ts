import {useEffect, useSyncExternalStore} from "react";
import {api, ApiError} from "../api/api.ts";
import {useAuth} from "../Context/authContext.ts";
import {parisDate} from "./advent.service.ts";
import {type Recap, RECAP_YEAR, recapInMenu} from "../../backend/src/utils/recap.ts";

/*
 * Récap de l'année (voir backend/src/utils/recap.ts et backend/src/routes/Recap.routes.ts).
 */

export const RECAP_PATH = "/recap";

export interface RecapStatus {
    year: number;
    open: boolean;
    // jusqu'au 10 janvier : carte en tête des pages de jeux et popup
    promoted: boolean;
    // jusqu'à la fin de janvier : entrée du menu du compte
    inMenu: boolean;
    // le joueur a joué dans l'année
    eligible: boolean;
    // administrateur, avant l'ouverture : tout se voit déjà, avec les chiffres du moment
    preview: boolean;
    gift: { credits: number; claimed: boolean };
}

// État gardé pour toute la visite : l'accueil, le header et le récap le partagent, une seule requête par joueur et par jour
let current: { key: string; status: RecapStatus | null } = {key: "", status: null};
const listeners = new Set<() => void>();

const setCurrent = (next: typeof current) => {
    current = next;
    listeners.forEach(l => l());
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const recapService = {
    status: () => api<RecapStatus>("/recap", {method: "GET"}),

    get(signal?: AbortSignal): Promise<Recap> {
        return api<Recap>(`/recap/${RECAP_YEAR}`, {method: "GET"}, signal);
    },

    // Prend le cadeau de la dernière carte ; déjà pris (autre appareil) : rien de plus à faire
    async claimGift(): Promise<void> {
        try {
            await api(`/recap/${RECAP_YEAR}/gift`, {method: "POST"});
        } catch (err) {
            if (!(err instanceof ApiError && err.status === 409)) throw err;
        }
        if (current.status) setCurrent({...current, status: {...current.status, gift: {...current.status.gift, claimed: true}}});
    },
};

/**
 * État du récap pour le joueur connecté (null tant qu'il n'est pas connu, ou s'il n'y a rien à montrer).
 * Demandé au serveur seulement en janvier, pour les administrateurs, ou sur la page du récap (`onPage`).
 */
export function useRecapStatus(onPage = false): RecapStatus | null {
    const {isLoggedIn, userId, isAdmin} = useAuth();
    const {key, status} = useSyncExternalStore(subscribe, () => current);
    const today = parisDate();
    const wanted = isLoggedIn && (onPage || isAdmin || recapInMenu(today)) ? `${userId}|${today}` : null;

    useEffect(() => {
        if (!wanted || current.key === wanted) return;
        setCurrent({key: wanted, status: null});
        recapService.status()
            .then(next => {
                if (current.key === wanted) setCurrent({key: wanted, status: next});
            })
            .catch(() => {
                // nouvel essai à la prochaine page ouverte
                if (current.key === wanted) setCurrent({key: "", status: null});
            });
    }, [wanted]);

    return wanted && key === wanted ? status : null;
}

// Carte du récap en tête des pages de jeux (jusqu'au 10 janvier ; dès maintenant pour les administrateurs)
export const recapOnHome = (status: RecapStatus | null): status is RecapStatus =>
    status !== null && status.eligible && (status.promoted || status.preview);

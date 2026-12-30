import {useState} from "react";
import {useAuth} from "../../Context/authContext.ts";
import {parisDate} from "../../Services/advent.service.ts";
import {useRecapStatus} from "../../Services/recap.service.ts";
import {RECAP_YEAR, recapPromoted} from "../../../backend/src/utils/recap.ts";

// Popup déjà vue dans ce navigateur
const SEEN_KEY = `jokr:recap${RECAP_YEAR}Seen`;

function seen(): boolean {
    try {
        return localStorage.getItem(SEEN_KEY) !== null;
    } catch {
        return false;
    }
}

function markSeen() {
    try {
        localStorage.setItem(SEEN_KEY, "1");
    } catch {
        // stockage indisponible (navigation privée...) : elle reviendra, rien de grave
    }
}

/**
 * Annonce du récap sur l'accueil, du 1er au 10 janvier, une fois par navigateur, tant que le cadeau n'est pas pris.
 * `first` : elle passe avant les autres annonces (nouveautés, saison), qui attendent aussi de savoir si le joueur a un
 * récap ; `show` : elle est à montrer maintenant.
 */
export function useRecapAnnouncement() {
    const {isLoggedIn} = useAuth();
    const status = useRecapStatus();
    const [due, setDue] = useState(() => recapPromoted(parisDate()) && !seen());
    const show = due && isLoggedIn && status !== null && status.promoted && status.eligible && !status.gift.claimed;
    return {
        first: due && isLoggedIn && (status === null || show),
        show,
        close: () => {
            markSeen();
            setDue(false);
        },
    };
}

import {useState} from "react";
import {parisDate} from "../../Services/advent.service.ts";
import {ADVENT_YEAR, adventPromoted} from "../../../backend/src/utils/advent.ts";

// Popup déjà vue dans ce navigateur
const SEEN_KEY = `jokr:advent${ADVENT_YEAR}Seen`;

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
 * Annonce du calendrier sur l'accueil. `replacesWhatsNew` : on est entre le 1er et le 25 décembre, la popup des
 * nouveautés ne s'affiche pas (même si l'annonce a déjà été vue) ; `show` : l'annonce est à montrer maintenant.
 */
export function useAdventAnnouncement() {
    const [replacesWhatsNew] = useState(() => adventPromoted(parisDate()));
    const [show, setShow] = useState(() => replacesWhatsNew && !seen());
    return {
        replacesWhatsNew,
        show,
        close: () => {
            markSeen();
            setShow(false);
        },
    };
}

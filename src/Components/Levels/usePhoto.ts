/**
 * Photo choisie pour chaque décor parmi celles de photos.ts, retenue par le navigateur : les flèches du crédit
 * (PhotoCredit) passent à la photo suivante ou précédente, et tous les décors affichés suivent le changement.
 */

import {useEffect, useState} from "react";
import type {Photo} from "./PhotoBackdrop.tsx";
import {PHOTOS} from "./photos.ts";

const STORAGE_KEY = "decor_photos";
// prévient les autres décors affichés (aperçus) qu'un choix a changé
const CHANGED = "decor-photos-changed";

function readChoices(): Record<string, number> {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, number>;
    } catch {
        return {};
    }
}

export type PhotoChoice = { photo: Photo; index: number; count: number; step: (delta: number) => void };

// key : le fichier du décor, comme dans photos.ts ; rien si ce décor n'a pas de photo
export function usePhoto(key: string): PhotoChoice | undefined {
    const [choices, setChoices] = useState(readChoices);

    useEffect(() => {
        const refresh = () => setChoices(readChoices());
        window.addEventListener(CHANGED, refresh);
        window.addEventListener("storage", refresh);
        return () => {
            window.removeEventListener(CHANGED, refresh);
            window.removeEventListener("storage", refresh);
        };
    }, []);

    const photos = PHOTOS[key];
    if (!photos?.length) return undefined;
    const count = photos.length;
    const index = ((choices[key] ?? 0) % count + count) % count;
    const step = (delta: number) => {
        const next = {...readChoices(), [key]: (index + delta + count) % count};
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
            // stockage indisponible (navigation privée) : le choix ne vaut que pour cette page
        }
        setChoices(next);
        window.dispatchEvent(new Event(CHANGED));
    };
    return {photo: photos[index]!, index, count, step};
}

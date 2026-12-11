/*
 * Partage d'un résultat : défi du jour réussi (« J'ai fait 2:31 au Queens du jour ! ») ou niveau réussi.
 * Le lien porte le résultat (?temps=151&de=Alice) : le serveur en fait l'aperçu du lien sur Discord, WhatsApp…
 * (« Alice a fait 2:31 au Queens du jour : feras-tu mieux ? », voir backend/src/utils/seoPages.ts).
 */

import {SEO_GAMES, SHARE_PARAMS, shortTime} from "../../backend/src/utils/seoPages.ts";

// Message (sans le lien, ajouté à part : les applications le mettent en aperçu) et lien
export type Share = { text: string; url: string };

// Temps au format court du message : "0:45", "2:31", "1:02:45"
export const shareTime = (ms: number) => shortTime(ms / 1000);

// « au Sudoku », « aux Tuyaux », « à la Boucle »
export function gameAt(gameCode: string, gameName: string): string {
    return SEO_GAMES[gameCode.toUpperCase()]?.at ?? `au ${gameName}`;
}

function shareUrl(path: string, params: Record<string, string | number>, player: string | null, origin: string): string {
    const query = new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)]));
    if (player) query.set(SHARE_PARAMS.player, player);
    return `${origin}${path}?${query}`;
}

export type DailyShare = { gameCode: string; gameName: string; durationMs: number };

// Défi du jour. Pas de place au classement : elle change encore jusqu'à minuit.
export function dailyShare({gameCode, gameName, durationMs}: DailyShare, player: string | null, origin = window.location.origin): Share {
    const code = gameCode.toUpperCase();
    return {
        text: `J'ai fait ${shareTime(durationMs)} ${gameAt(code, gameName)} du jour ! Viens jouer contre moi sur JokR :`,
        url: shareUrl(`/defi/${code}`, {[SHARE_PARAMS.seconds]: Math.max(1, Math.floor(durationMs / 1000))}, player, origin),
    };
}

// Niveau réussi (mode Niveaux) : le lien mène à la carte des niveaux du jeu
export function levelShare(gameCode: string, gameName: string, level: number, player: string | null, origin = window.location.origin): Share {
    const code = gameCode.toUpperCase();
    return {
        text: `J'ai réussi le niveau ${level} ${gameAt(code, gameName)} sur JokR ! Il y en a 1000, à toi de jouer :`,
        url: shareUrl(`/niveaux/${code}`, {[SHARE_PARAMS.level]: level}, player, origin),
    };
}

/**
 * Menu de partage du système s'il existe (téléphone), sinon copie du message et du lien.
 * "shared" : partagé (ou menu fermé) · "copied" : copié · "failed" : rien n'a marché
 */
export async function shareResult({text, url}: Share): Promise<"shared" | "copied" | "failed"> {
    if (typeof navigator.share === "function") {
        try {
            await navigator.share({title: "JokR", text, url});
            return "shared";
        } catch (err) {
            // Menu fermé sans partager : rien à signaler
            if ((err as Error).name === "AbortError") return "shared";
        }
    }
    try {
        await navigator.clipboard.writeText(`${text} ${url}`);
        return "copied";
    } catch {
        return "failed";
    }
}

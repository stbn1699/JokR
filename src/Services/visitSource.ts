/*
 * D'où vient le joueur (statistiques) : une page qui intègre JokR (la page itch.io, voir itch/index.html)
 * ouvre le site avec ?source=itch. On garde cette origine pour toute la visite (sessionStorage : elle suit
 * les changements de page et les rechargements, et s'oublie quand l'onglet se ferme), on la retire de
 * l'adresse, et api.ts l'envoie à chaque requête dans l'en-tête X-JokR-Source.
 * Le serveur la note sur les parties lancées et sur les comptes créés (backend/src/utils/visitSource.ts).
 * Une nouvelle origine s'ajoute dans VISIT_SOURCES (ici et dans le serveur).
 */

const VISIT_SOURCES = ["itch"] as const;
const PARAM = "source";
const STORAGE_KEY = "jokr:visitSource";
export const VISIT_SOURCE_HEADER = "X-JokR-Source";

const isKnown = (value: string | null): value is typeof VISIT_SOURCES[number] =>
    value !== null && (VISIT_SOURCES as readonly string[]).includes(value);

// À appeler une fois au démarrage, avant le routeur : lit ?source= et le retire de l'adresse
export function captureVisitSource(): void {
    const url = new URL(window.location.href);
    const value = url.searchParams.get(PARAM);
    if (value === null) return;
    if (isKnown(value)) {
        try {
            sessionStorage.setItem(STORAGE_KEY, value);
        } catch {
            // stockage indisponible : la visite ne sera pas comptée, rien de grave
        }
    }
    url.searchParams.delete(PARAM);
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

// Origine de la visite en cours (ex. "itch"), null si le joueur est venu directement
export function visitSource(): string | null {
    try {
        const value = sessionStorage.getItem(STORAGE_KEY);
        return isKnown(value) ? value : null;
    } catch {
        return null;
    }
}

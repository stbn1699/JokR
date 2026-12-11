import type {Request} from "express";

/*
 * D'où vient le joueur (statistiques) : une page qui intègre JokR ajoute ?source=<nom> à l'adresse du site,
 * le front la garde pendant la visite et l'envoie à chaque requête dans l'en-tête X-JokR-Source
 * (voir src/Services/visitSource.ts). Seules les origines connues sont gardées.
 * Une nouvelle origine s'ajoute dans VISIT_SOURCES (ici et dans le front).
 */
export const VISIT_SOURCES = ["itch"] as const;
export type VisitSource = typeof VISIT_SOURCES[number];

export const VISIT_SOURCE_HEADER = "x-jokr-source";

export function visitSource(req: Request): VisitSource | null {
    const value = req.headers[VISIT_SOURCE_HEADER];
    return typeof value === "string" && (VISIT_SOURCES as readonly string[]).includes(value) ? value as VisitSource : null;
}

/*
 * Version du site ouverte dans un onglet, comparée à celle que sert ce serveur. Un onglet resté ouvert (téléphone
 * en veille pendant une mise à jour) garde l'ancien site : chaque onglet envoie sa version avec sa présence
 * (POST /maintenance/presence, en-tête X-JokR-Version), et le serveur lui demande de se recharger si elle est différente.
 */

export const FRONT_VERSION_HEADER = "X-JokR-Version";

// Version du site compilé : <meta name="jokr-app" content="7.0.2"> de index.html, écrite au build (vite.config.ts)
export const readFrontVersion = (indexHtml: string): string | null =>
    /<meta name="jokr-app" content="(\d+\.\d+\.\d+)"/.exec(indexHtml)?.[1] ?? null;

/*
 * Que répondre à un onglet ?
 * - ok : bonne version (ou version servie inconnue : en dev, le site n'est pas servi par ce serveur)
 * - reload : l'onglet sait se recharger, il suffit de le lui dire
 * - unavailable : site d'avant la 7.0.2, qui n'envoie pas sa version et ne connaît pas `reload`. Il ne se recharge
 *   que lorsque le serveur revient après une coupure : on lui répond une erreur jusqu'à ce qu'il affiche l'écran
 *   de mise à jour (closed), puis la réponse normale lui fait recharger l'accueil.
 */
export function checkFrontVersion(sent: string | undefined, served: string | null, closed: boolean): "ok" | "reload" | "unavailable" {
    if (served === null || sent === served) return "ok";
    if (sent !== undefined) return "reload";
    return closed ? "ok" : "unavailable";
}

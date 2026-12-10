import {DAILY_HOME} from "./dailyGames.ts";

// Pages de jeu (partie libre, défi du jour, défi d'un jour passé, défi d'un·e ami·e, niveau, partie de Quizz) : sur
// téléphone, tout doit tenir dans l'écran (la carte des niveaux, /niveaux/<jeu>, et la page d'un thème du Quizz n'en sont pas)
export const isGameRoute = (pathname: string) =>
    /^\/(?:(?:playgame|defi|defi-ami)\/[^/]+|niveaux\/[^/]+\/\d+|saison\/niveaux\/\d+|quizz\/[^/]+\/(?:solo|duel)$)/.test(pathname);

// Tables du Hasard (pas la liste des machines ni la loterie) : sur téléphone, le plateau et la mise tiennent dans l'écran
export const isCasinoGameRoute = (pathname: string) => /^\/hasard\/(?:plinko|roulette|blackjack|keno|poker|machines\/[^/]+)/.test(pathname);

// Partie en cours sur une page de jeu (partie libre, défi du jour ou d'un jour passé, défi d'un·e ami·e, niveau) : le
// header du site est caché (pas de clic par mégarde, pas de distraction) et une barre discrète (GameExitBar) ramène
// d'où l'on vient. `to` : la page de retour, `label` : son nom. null : le header reste (les parties du Quizz le cachent
// elles-mêmes avec leur propre bouton, les tables du Hasard le gardent pour le solde de crédits).
export function gameExit(pathname: string): { to: string; label: string } | null {
    const level = /^\/niveaux\/([^/]+)\/\d+$/.exec(pathname);
    if (level) return {to: `/niveaux/${level[1]}`, label: "Niveaux"};
    if (/^\/saison\/niveaux\/\d+$/.test(pathname)) return {to: "/saison/niveaux", label: "Niveaux de saison"};
    if (/^\/defi\/[^/]+/.test(pathname)) return {to: DAILY_HOME, label: "Défis du jour"};
    if (/^\/(?:playgame|defi-ami)\/[^/]+/.test(pathname)) return {to: "/", label: "Accueil"};
    return null;
}

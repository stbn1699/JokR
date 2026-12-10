import {api} from "../api/api.ts";
import type {Friendship} from "./friends.service.ts";

// Stats d'un joueur (masquées s'il a choisi de ne pas les montrer)
export interface PlayerStats {
    xp: number;
    credits: number;
    createdAt: string;
    // Place au classement XP globale
    xpRank: { rank: number; total: number } | null;
    // Victoires, tous jeux confondus
    wins: number;
    // Tous les jeux, même jamais gagnés (les plus joués d'abord) ; meilleur temps avec la grille de cette partie
    games: {
        code: string;
        name: string;
        level: number;
        xp: number;
        wins: number;
        bestMs: number | null;
        bestGridSize: number | null;
        bestEmptyCells: number | null;
    }[];
    // Défis du jour réussis, et gagnés (meilleur temps du jour)
    daily: { completions: number; firsts: number };
}

// Badge d'une saison : niveau de saison atteint ; completed : les 200 niveaux de saison réussis
export interface SeasonBadge {
    id: string;
    name: string;
    year: number;
    level: number;
    levelsDone: number;
    completed: boolean;
}

// Profil public d'un joueur (GET /players/:username)
// Toujours visibles : pseudo, icône, niveau. stats / recent valent null si le joueur les a masqués.
export interface PlayerProfile {
    username: string;
    avatar: string;
    // Pronoms choisis par le joueur (null : aucun), toujours visibles
    pronouns: string | null;
    level: number;
    // Niveau de saison : numéro et couleur de la pastille (null entre deux saisons)
    seasonLevel: number | null;
    // Badges des saisons jouées, la plus récente d'abord (voir backend/src/utils/seasonLevels.ts)
    seasons: SeasonBadge[];
    // Flamme : jours de suite (0 sans série en cours) et record
    streak: number;
    streakBest: number;
    // C'est le joueur connecté : il voit toujours tout
    isOwner: boolean;
    // Lien avec le joueur connecté (null pour un invité ou sa propre page)
    friendship: Friendship | null;
    stats: PlayerStats | null;
    // Dernières victoires
    recent: { code: string; name: string; gridSize: number; emptyCells: number; durationMs: number; finishedAt: string }[] | null;
}

export const playerService = {
    profile(username: string, signal?: AbortSignal): Promise<PlayerProfile> {
        return api<PlayerProfile>(`/players/${encodeURIComponent(username)}`, {method: "GET"}, signal);
    },
};

// Adresse de la page d'un joueur
export const playerPath = (username: string) => `/joueur/${encodeURIComponent(username)}`;

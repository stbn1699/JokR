import {api} from "../api/api.ts";

export interface LeaderboardEntry {
    rank: number;
    username: string;
    // graine de l'icône de profil
    avatar: string;
    // niveau global du joueur (contour de son icône)
    userLevel: number;
    // niveau de saison (numéro et couleur de la pastille), null entre deux saisons
    seasonLevel: number | null;
    // niveau sur ce classement : global (XP) ou sur le jeu
    level: number;
    xp: number;
    // Seulement pour le classement d'un jeu : victoires et niveaux réussis (le classement suit les niveaux) ;
    // pour celui de la saison, `levels` : niveaux d'hiver réussis (et `level` / `xp` : niveau et XP de la saison)
    gamesWon?: number;
    levels?: number;
    // Seulement pour le classement des crédits
    credits?: number;
    // Flamme du joueur : jours de suite (0 sans série), et son record (classement de la flamme)
    streak?: number;
    streakBest?: number;
    // Seulement pour le classement du Quizz : points cumulés, parties finies et duels gagnés
    points?: number;
    games?: number;
    duelsWon?: number;
}

export interface Leaderboard {
    entries: LeaderboardEntry[];
    // Place du joueur connecté (null si invité ou jamais classé)
    me: { rank: number; total: number; level: number; xp?: number; gamesWon?: number; levels?: number; credits?: number; streak?: number; streakBest?: number; points?: number; games?: number; duelsWon?: number } | null;
    // Seulement pour le classement d'un jeu qui a un mode Niveaux : nombre de niveaux du jeu
    levelCount?: number;
}

export const leaderboardService = {
    // Classement de la saison en cours (XP de la saison, puis niveaux d'hiver réussis)
    season(signal?: AbortSignal, friendsOnly = false): Promise<Leaderboard> {
        return api<Leaderboard>(`/leaderboard/season${friendsOnly ? "?amis=1" : ""}`, {method: "GET"}, signal);
    },

    // Classement par XP globale
    // friendsOnly : seulement le joueur connecté et ses amis, avec leur place dans le classement complet
    xp(signal?: AbortSignal, friendsOnly = false): Promise<Leaderboard> {
        return api<Leaderboard>(`/leaderboard/xp${friendsOnly ? "?amis=1" : ""}`, {method: "GET"}, signal);
    },

    // Classement par crédits (ceux que le joueur a en ce moment)
    credits(signal?: AbortSignal, friendsOnly = false): Promise<Leaderboard> {
        return api<Leaderboard>(`/leaderboard/credits${friendsOnly ? "?amis=1" : ""}`, {method: "GET"}, signal);
    },

    // Classement de la flamme (jours de suite avec une grille réussie)
    streak(signal?: AbortSignal, friendsOnly = false): Promise<Leaderboard> {
        return api<Leaderboard>(`/leaderboard/streak${friendsOnly ? "?amis=1" : ""}`, {method: "GET"}, signal);
    },

    // Classement du Quizz (points cumulés sur les parties finies)
    quizz(signal?: AbortSignal, friendsOnly = false): Promise<Leaderboard> {
        return api<Leaderboard>(`/leaderboard/quizz${friendsOnly ? "?amis=1" : ""}`, {method: "GET"}, signal);
    },

    // Classement d'un jeu (niveau / XP sur ce jeu)
    game(gameCode: string, signal?: AbortSignal, friendsOnly = false): Promise<Leaderboard> {
        return api<Leaderboard>(`/leaderboard/games/${encodeURIComponent(gameCode.toLowerCase())}${friendsOnly ? "?amis=1" : ""}`, {method: "GET"}, signal);
    },
};

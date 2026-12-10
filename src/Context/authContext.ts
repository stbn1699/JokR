import {createContext, useContext} from "react";
import type {LoggedUser} from "../Models/loggedUser.model.ts";
import type {UserSeason, UserStreak} from "../Models/user.model.ts";

/*
 * Session de l'utilisateur connecté, partagée dans toute l'app (voir AuthProvider).
 * Les composants qui l'utilisent se mettent à jour dès qu'elle change.
 */
export type AuthState = {
    userId: string | null;
    username: string | null;
    level: number;
    xp: number;
    credits: number;
    // Graine de l'icône de profil (null tant que le profil n'est pas chargé)
    avatar: string | null;
    // Administrateur : accès à la page Statistiques
    isAdmin: boolean;
    // Fond du site choisi dans la boutique (null : fond par défaut)
    background: string | null;
    // Mode admin (« mode fantôme ») : niveau max et crédits illimités affichés, rien ne compte
    adminMode: boolean;
    // Flamme : jours de suite, record, bonus de la prochaine victoire (null tant que le profil n'est pas chargé)
    streak: UserStreak | null;
    // Niveau de saison : numéro et couleur de la pastille de l'icône (null entre deux saisons ou pas chargé)
    season: UserSeason | null;
};

export type AuthContextValue = AuthState & {
    isLoggedIn: boolean;
    // vrais niveau, XP et crédits du compte (level, xp et credits valent 100, 0 et « illimité » en mode admin)
    account: { level: number; xp: number; credits: number };
    login: (user: LoggedUser) => void;
    logout: () => void;
    // Recharge niveau, XP et crédits depuis le serveur (après une victoire par exemple)
    refresh: () => Promise<void>;
    // Icône de profil changée : le header se met à jour tout de suite
    setAvatar: (avatar: string) => void;
    // Fond choisi dans la boutique (appliqué tout de suite au site), et crédits après un achat
    setBackground: (background: string | null) => void;
    setCredits: (credits: number) => void;
    // Relit la flamme si elle n'est pas encore allumée aujourd'hui (après une mise, une partie de quizz…)
    touchStreak: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>");
    return ctx;
}

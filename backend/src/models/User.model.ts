/*
 * Type représentant un utilisateur dans l'application
 * - id : identifiant unique (UUID)
 * - username : nom d'affichage / identifiant public
 * - email : adresse email unique (null si inscrit avec Google / Discord sans email vérifié)
 * - password : mot de passe hashé, null si inscrit avec Google / Discord (ne jamais exposer côté client)
 * - user_level : niveau de l'utilisateur dans le système de progression
 * - user_xp : XP courante de l'utilisateur
 * - credits : crédits à miser sur les jeux de hasard
 * - is_admin : accès à la page Statistiques (jamais renvoyé dans un profil public)
 * - avatar : graine de l'icône de profil (texte a-z0-9, l'icône est dessinée par le site)
 * - show_stats / show_history : les autres joueurs voient ses stats / ses dernières victoires
 * - pronouns : pronoms affichés sur sa page (texte libre, null : rien d'affiché)
 * - last_version : dernière version du site vue (popup des nouveautés), null pour un compte tout neuf
 * - background : fond du site choisi dans la boutique (null : fond par défaut)
 */
export type User = {
	id: string;
	username: string;
	email: string | null;
	password: string | null;
    user_level: number;
    user_xp: number;
    credits: number;
    is_admin: boolean;
    avatar: string;
    show_stats: boolean;
    show_history: boolean;
    pronouns: string | null;
    last_version: string | null;
    background: string | null;
    // dés choisis dans la boutique (Yams), null : les dés classiques
    dice_skin?: string | null;
    // signes du morpion choisis dans la boutique, null : au crayon
    mark_style?: string | null;
    // jetons du quatre en ligne choisis dans la boutique, null : les classiques
    disc_style?: string | null;
};

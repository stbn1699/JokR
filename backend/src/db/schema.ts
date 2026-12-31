import type { ColumnType, Generated } from "kysely";
import type {BlackjackState} from "../utils/blackjack.js";
import type {PokerState} from "../utils/poker.js";
import type {GiftPopupFormat, GiftRewards, GrantedGift} from "../utils/giftCodes.js";

/*
 * Déclarations de type représentant le schéma de la base de données pour Kysely.
 * Chaque Table type décrit les colonnes et leurs types.
 */
export type GamesTable = {
	code: string;
	designation: string;
    base_xp: number;
    // Version du site à laquelle le jeu est apparu (pastille « Nouveau »)
    added_in: Generated<string>;
};

export type UsersTable = {
	id: Generated<string>;
	username: string;
	// null : inscrit avec Google / Discord sans email vérifié
	email: string | null;
	// null : inscrit avec Google / Discord, sans mot de passe
	password: string | null;
    user_level: number;
    user_xp: number;
    // Crédits à miser sur les jeux de hasard (gagnés en finissant des puzzles)
    credits: Generated<number>;
    // Tours de roue gagnés en plus (passe de saison), utilisés quand les tours du jour sont épuisés
    bonus_spins: Generated<number>;
    created_at: Generated<Date>;
    // Dernière activité (requête authentifiée), null si jamais vu depuis l'ajout de la colonne
    last_seen_at: Date | null;
    // Origine de la visite pendant laquelle le compte a été créé (ex. "itch"), null : venu directement
    signup_source: string | null;
    // Administrateur (page Statistiques) : modifié directement en base, sans redémarrage
    is_admin: Generated<boolean>;
    // Icône de profil : graine texte (a-z0-9), dessinée par le site
    avatar: Generated<string>;
    // Visibilité de sa page pour les autres joueurs (stats, dernières victoires)
    show_stats: Generated<boolean>;
    show_history: Generated<boolean>;
    // Pronoms affichés sur sa page (texte libre, null : rien d'affiché)
    pronouns: string | null;
    // Dernière version du site vue (popup des nouveautés), null pour un compte tout neuf
    last_version: string | null;
    // Fond du site choisi dans la boutique (null : fond par défaut)
    background: string | null;
    // bille de Plinko choisie dans la boutique (null : bille par défaut)
    plinko_ball: string | null;
    // jeu de jetons choisi dans la boutique (null : jetons classiques)
    chip_set: string | null;
    victory_effect: string | null;
    // dés choisis dans la boutique (Yams), null : les dés classiques
    dice_skin: string | null;
    // signes du morpion choisis dans la boutique, null : au crayon
    mark_style: string | null;
    // jetons du quatre en ligne choisis dans la boutique, null : les classiques
    disc_style: string | null;
    // styles retirés de la boutique le 2026-12-26
    yams_felt: string | null;
    pool_table: string | null;
    pool_balls: string | null;
    pool_cue: string | null;
    // mode admin (« mode fantôme ») actif : voir services/adminMode.ts
    admin_mode: Generated<boolean>;
    // Flamme : jours de suite où le joueur a joué, record, dernier jour joué (Paris), restes du bonus (voir utils/streak.ts)
    streak_days: Generated<number>;
    streak_best: Generated<number>;
    streak_last_date: string | null;
    streak_xp_carry: Generated<number>;
    streak_credits_carry: Generated<number>;
};

// Boutique : objets achetés
export type UserItemsTable = {
    user_id: string;
    item_id: string;
    price: number;
    purchased_at: Generated<Date>;
};

// Comptes Google / Discord liés à un joueur
export type UserIdentitiesTable = {
    provider: string;
    provider_user_id: string;
    user_id: string;
    email: string | null;
    display_name: string | null;
    created_at: Generated<Date>;
};

export type GameStatsTable = {
    user_id: string;
    game_code: string;
    games_won: number;
    game_level: number;
    game_xp: number;
}

// Une ligne par partie gagnée (historique, temps, records)
export type GameResultsTable = {
    id: Generated<string>;
    user_id: string;
    game_code: string;
    grid_size: number;
    empty_cells: number;
    duration_ms: number;
    xp: number;
    credits: number;
    finished_at: Generated<Date>;
};

// Défi du jour : une grille par jeu et par jour (puzzle stocké en JSON)
export type DailyChallengesTable = {
    challenge_date: string;
    game_code: string;
    // lu tel quel (JSON déjà décodé), écrit sous forme de texte JSON
    puzzle: ColumnType<unknown, string, string>;
    grid_size: number;
    empty_cells: number;
    created_at: Generated<Date>;
};

// Une réussite du défi par joueur, jeu et jour
export type DailyResultsTable = {
    challenge_date: string;
    game_code: string;
    user_id: string;
    duration_ms: number;
    finished_at: Generated<Date>;
};

// Statistiques : une ligne par partie lancée (invités compris)
export type GameSessionsTable = {
    id: Generated<string>;
    game_id: string | null;
    game_code: string;
    mode: GameMode;
    user_id: string | null;
    logged_in: boolean;
    grid_size: number;
    empty_cells: number;
    device: Device | null;
    // Origine de la visite (ex. "itch", voir utils/visitSource.ts), null : venu directement
    source: string | null;
    started_at: Generated<Date>;
    finished_at: Date | null;
    duration_ms: number | null;
    failed_attempts: Generated<number>;
};

// Notifications des joueurs (cloche du header)
export type NotificationsTable = {
    id: Generated<string>;
    user_id: string;
    // sorte : daily_results (places aux défis d'un jour)
    kind: string;
    // ce qu'elle concerne (ex. date du défi) : une seule par joueur, sorte et ref
    ref: string;
    // lu tel quel (JSON déjà décodé), écrit sous forme de texte JSON
    data: ColumnType<unknown, string, string>;
    created_at: Generated<Date>;
    // null tant que le joueur ne l'a pas vue
    read_at: Date | null;
    // version envoyée en push : à envoyer tant qu'elle diffère de created_at
    pushed_at: Generated<Date | null>;
};

// Appareils abonnés aux notifications push
export type PushSubscriptionsTable = {
    id: Generated<string>;
    user_id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    created_at: Generated<Date>;
};

// Amis : demande (pending) puis amitié acceptée (accepted)
export type FriendshipsTable = {
    requester_id: string;
    addressee_id: string;
    status: Generated<"pending" | "accepted">;
    created_at: Generated<Date>;
    accepted_at: Date | null;
};

// Défis entre amis : grille envoyée, et amis défiés (partie lancée, temps)
export type FriendChallengesTable = {
    id: Generated<string>;
    sender_id: string;
    game_code: string;
    // lu tel quel (JSON déjà décodé), écrit sous forme de texte JSON
    puzzle: ColumnType<unknown, string, string>;
    grid_size: number;
    empty_cells: number;
    // temps de celui qui a envoyé sa grille ; null pour un duel (son temps est dans friend_challenge_players)
    sender_ms: number | null;
    // duel lancé depuis l'onglet Social (Facile, Moyen, Difficile, Expert ou Standard) ; null = grille envoyée
    difficulty: string | null;
    created_at: Generated<Date>;
};

// Discussion entre ami·e·s (onglet Social) : un texte ou un défi
export type SocialMessagesTable = {
    id: Generated<string>;
    sender_id: string;
    recipient_id: string;
    body: string | null;
    challenge_id: string | null;
    created_at: Generated<Date>;
    read_at: Date | null;
};

export type FriendChallengePlayersTable = {
    challenge_id: string;
    user_id: string;
    game_id: string | null;
    duration_ms: number | null;
    finished_at: Date | null;
};

export type GameMode = "free" | "daily" | "replay";
export type Device = "mobile" | "tablet" | "desktop";

export type FeedbackTable = {
    id: Generated<string>;
    user_id: string;
    // bug (problème signalé) ou idea (amélioration suggérée)
    kind: string;
    message: string;
    // page d'où le joueur a écrit, navigateur et appareil
    page: string | null;
    user_agent: string | null;
    created_at: Generated<Date>;
    // null tant que l'administrateur ne l'a pas traité
    done_at: Date | null;
};

export type CasinoPlaysTable = {
    id: Generated<string>;
    user_id: string;
    // plinko ou roulette
    game: string;
    bet: number;
    payout: number;
    // graine du tirage (bigint en base : lue comme texte, écrite comme nombre)
    seed: ColumnType<string, number, number>;
    // résultat (Plinko : numéro de la case)
    outcome: number;
    created_at: Generated<Date>;
};

// Roulette en direct : numéro tiré à chaque tour (bigint en base, lu comme texte : à convertir avec Number)
export type RouletteRoundsTable = {
    id: number;
    number: number;
    drawn_at: Generated<Date>;
};

// Tirages des loteries du Hasard (jour, semaine, mois) ; winner_id null : personne n'avait de ticket
export type LotteryDrawsTable = {
    id: Generated<number>;
    kind: string;
    draw_date: string;
    period_start: Date;
    period_end: Date;
    total_bet: number;
    total_tickets: number;
    prize: number;
    winner_id: string | null;
    winner_tickets: number | null;
    drawn_at: Generated<Date>;
};

// Jetons de la roulette en direct ; payout reste null tant que le tour n'est pas payé
export type RouletteBetsTable = {
    id: Generated<string>;
    round_id: number;
    user_id: string;
    key: string;
    amount: number;
    payout: number | null;
    // posé en mode admin : invisible des autres, sans crédits, absent des statistiques
    ghost: Generated<boolean>;
    // geste qui a posé le jeton (clic, glisser, « Reproduire ma mise ») : « Annuler la dernière mise »
    bet_group: string | null;
    created_at: Generated<Date>;
};

// Roue du jour du Hasard : un lancer par joueur et par jour (heure de Paris)
// Pubs récompensées (voir utils/adRewards.ts) : une ligne par pub lancée, payée une fois regardée
export type AdRewardsTable = {
    id: Generated<string>;
    user_id: string;
    // jour (Paris) où la pub compte : celui où elle a été payée
    reward_date: string;
    started_at: Generated<Date>;
    claimed_at: Date | null;
    credits: Generated<number>;
};

// Calendrier de l'avent (voir utils/advent.ts) : une ligne par case ouverte, par joueur et par année
export type AdventOpeningsTable = {
    user_id: string;
    year: number;
    day: number;
    // ce que la case a donné (objet déjà possédé : des crédits à la place)
    credits: Generated<number>;
    xp: Generated<number>;
    item_id: string | null;
    opened_at: Generated<Date>;
};

// Saisons (voir utils/seasons.ts) : XP gagnée par chaque joueur pendant une saison
export type SeasonProgressTable = {
    user_id: string;
    season_id: string;
    xp: Generated<number>;
    // niveaux dont la récompense du passe est récupérée (le joueur clique dessus)
    claimed_levels: Generated<number[]>;
};

// Niveaux de saison (voir utils/seasonLevels.ts) : niveaux réussis par chaque joueur (slot : 1 à 200)
export type SeasonLevelProgressTable = {
    user_id: string;
    season_id: string;
    slot: number;
    best_ms: number;
    completed_at: Generated<Date>;
};

// Quizz : toutes les questions, celles du site (number, sans auteur) et celles proposées par les joueurs (voir
// utils/quizz.ts), jouables une fois validées
export type QuizzQuestionsTable = {
    id: Generated<string>;
    topic_id: string;
    // numéro fixe d'une question du site dans son thème ; vide pour une question d'un joueur
    number: number | null;
    question: string;
    // les 4 réponses, la bonne en premier
    answers: string[];
    author_id: string | null;
    // pending, approved ou rejected
    status: Generated<string>;
    created_at: Generated<Date>;
    reviewed_by: string | null;
    reviewed_at: Date | null;
};

// Quizz : questions contestées par les joueurs en fin de partie (voir utils/quizz.ts, parseReport)
export type QuizzReportsTable = {
    id: Generated<string>;
    topic_id: string;
    question: string;
    // les 4 réponses, la bonne en premier
    answers: string[];
    picked: string | null;
    reason: Generated<string>;
    reporter_id: string | null;
    // pending, fixed ou dismissed
    status: Generated<string>;
    created_at: Generated<Date>;
    reviewed_by: string | null;
    reviewed_at: Date | null;
};

// Quizz : parties (solo et duels) et chaque réponse donnée, pour les statistiques (voir utils/quizzGames.ts)
export type QuizzGamesTable = {
    id: Generated<string>;
    user_id: string;
    // solo, random, friend ou live
    mode: string;
    duel_id: string | null;
    topic_id: string;
    // [{ key, question, answers, correct, topic, category }] (JSON)
    questions: ColumnType<unknown, string, string>;
    answered: Generated<number>;
    score: Generated<number>;
    created_at: Generated<Date>;
    finished_at: Date | null;
};

export type QuizzAnswersTable = {
    game_id: string;
    round: number;
    user_id: string;
    mode: string;
    question_key: string;
    question: string;
    topic_id: string;
    category: string;
    mix_id: string | null;
    picked: number | null;
    correct: boolean;
    ms: number;
    points: number;
    created_at: Generated<Date>;
};

// Quizz : duels (voir utils/quizzDuel.ts) : contre un·e ami·e (en direct ou chacun son tour) ou un adversaire au hasard
export type QuizzDuelsTable = {
    id: Generated<string>;
    topic_id: string;
    random: boolean;
    live: Generated<boolean>;
    // [{ question, answers, correct }] (JSON)
    questions: ColumnType<unknown, string, string>;
    challenger_id: string;
    // [{ index, ms }] (JSON)
    challenger_answers: ColumnType<unknown, string | undefined, string>;
    challenger_score: number | null;
    challenger_seen_at: Date | null;
    opponent_id: string | null;
    claimed_at: Date | null;
    opponent_answers: ColumnType<unknown, string | undefined, string>;
    opponent_score: number | null;
    created_at: Generated<Date>;
    started_at: Date | null;
    finished_at: Date | null;
};

// Quizz : thèmes créés par les joueurs (voir utils/quizzThemes.ts) : brouillon, soumis, validé ou refusé
export type QuizzThemesTable = {
    id: Generated<string>;
    author_id: string | null;
    status: Generated<string>;
    // identifiant d'adresse, donné à la validation
    slug: string | null;
    name: Generated<string>;
    description: Generated<string>;
    category: Generated<string>;
    color: Generated<string>;
    wiki_url: Generated<string>;
    wiki_title: string | null;
    summary: string[] | null;
    // [{ question, answers }] (JSON) tant que le thème n'est pas validé
    questions: ColumnType<unknown, string | undefined, string>;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
    submitted_at: Date | null;
    reviewed_by: string | null;
    reviewed_at: Date | null;
};

export type DailyWheelSpinsTable = {
    user_id: string;
    spin_date: string;
    // 1er, 2e… lancer du jour (une case « relance » en donne un de plus)
    attempt: Generated<number>;
    segment: number;
    // bille de Plinko offerte par la case « cadeau »
    item_id: string | null;
    credits: Generated<number>;
    xp: Generated<number>;
    created_at: Generated<Date>;
};

// Tickets de loterie offerts (roue du jour), en plus de ceux gagnés en misant
export type LotteryBonusTicketsTable = {
    id: Generated<number>;
    user_id: string;
    kind: string;
    tickets: number;
    source: Generated<string>;
    created_at: Generated<Date>;
};

// Codes cadeaux (voir utils/giftCodes.ts) : code normalisé (jamais modifié), le reste se modifie
export type GiftCodesTable = {
    id: Generated<number>;
    code: string;
    label: string;
    note: Generated<string>;
    max_uses: number | null;
    expires_at: Date | null;
    active: Generated<boolean>;
    // GiftRewards, lu tel quel (JSON déjà décodé), écrit sous forme de texte JSON
    rewards: ColumnType<GiftRewards, string, string>;
    popup_title: Generated<string>;
    popup_body: Generated<string>;
    popup_format: Generated<GiftPopupFormat>;
    popup_css: Generated<string>;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
};

// Utilisations des codes cadeaux : une par compte et par code (rewards : GrantedGift, ce qui a vraiment été donné)
export type GiftCodeUsesTable = {
    code_id: number;
    user_id: string;
    rewards: ColumnType<GrantedGift, string, string>;
    used_at: Generated<Date>;
};

// Blackjack en solo : main de chaque joueur, gardée par le serveur (state : BlackjackState, voir utils/blackjack.ts)
export type BlackjackHandsTable = {
    id: Generated<string>;
    user_id: string;
    state: ColumnType<BlackjackState, string, string>;
    ghost: Generated<boolean>;
    finished: Generated<boolean>;
    created_at: Generated<Date>;
    updated_at: ColumnType<Date, Date | undefined, Date>;
};

// Poker à 5 cartes en solo : main de chaque joueur, gardée par le serveur (state : PokerState, voir utils/poker.ts)
export type PokerHandsTable = {
    id: Generated<string>;
    user_id: string;
    state: ColumnType<PokerState, string, string>;
    ghost: Generated<boolean>;
    finished: Generated<boolean>;
    created_at: Generated<Date>;
    updated_at: ColumnType<Date, Date | undefined, Date>;
};

// Crédits posés sur une table de poker du multijoueur (voir services/pokerBank.ts)
export type PokerStakesTable = {
    table_id: string;
    user_id: string;
    cave: number;
    stack: number;
    created_at: Generated<Date>;
    updated_at: ColumnType<Date, Date | undefined, Date>;
};

// Mode Niveaux des puzzles : niveaux réussis par chaque joueur
export type PuzzleLevelProgressTable = {
    user_id: string;
    game_code: string;
    level: number;
    best_ms: number;
    completed_at: Generated<Date>;
};

// Succès débloqués (voir utils/achievements.ts) ; seen_at null tant que le site n'a pas montré la popup
export type UserAchievementsTable = {
    user_id: string;
    achievement_id: string;
    reward: number;
    unlocked_at: Generated<Date>;
    seen_at: Date | null;
};

// Statistiques des succès (bigint en base : lu comme texte, écrit comme nombre)
export type UserAchievementStatsTable = {
    user_id: string;
    key: string;
    value: ColumnType<string, number, number>;
};

// Parties de puzzle en cours (voir services/puzzleSaves.ts)
export type PuzzleSavesTable = {
    game_id: string;
    game_code: string;
    user_id: string | null;
    slot: string | null;
    state: ColumnType<unknown, string, string>;
    // bigint : lu en texte
    played_ms: ColumnType<string, number, number>;
    seen_at: Date;
    paused: boolean;
    created_at: Date;
};

export type DB = {
    puzzle_saves: PuzzleSavesTable;
	games: GamesTable;
	users: UsersTable;
    user_identities: UserIdentitiesTable;
    game_stats: GameStatsTable;
    game_results: GameResultsTable;
    daily_challenges: DailyChallengesTable;
    daily_results: DailyResultsTable;
    game_sessions: GameSessionsTable;
    notifications: NotificationsTable;
    push_subscriptions: PushSubscriptionsTable;
    friendships: FriendshipsTable;
    friend_challenges: FriendChallengesTable;
    friend_challenge_players: FriendChallengePlayersTable;
    social_messages: SocialMessagesTable;
    user_items: UserItemsTable;
    feedback: FeedbackTable;
    casino_plays: CasinoPlaysTable;
    roulette_rounds: RouletteRoundsTable;
    roulette_bets: RouletteBetsTable;
    lottery_draws: LotteryDrawsTable;
    daily_wheel_spins: DailyWheelSpinsTable;
    ad_rewards: AdRewardsTable;
    advent_openings: AdventOpeningsTable;
    season_progress: SeasonProgressTable;
    season_level_progress: SeasonLevelProgressTable;
    quizz_questions: QuizzQuestionsTable;
    quizz_themes: QuizzThemesTable;
    quizz_duels: QuizzDuelsTable;
    quizz_reports: QuizzReportsTable;
    quizz_games: QuizzGamesTable;
    quizz_answers: QuizzAnswersTable;
    lottery_bonus_tickets: LotteryBonusTicketsTable;
    blackjack_hands: BlackjackHandsTable;
    poker_hands: PokerHandsTable;
    poker_stakes: PokerStakesTable;
    puzzle_level_progress: PuzzleLevelProgressTable;
    user_achievements: UserAchievementsTable;
    user_achievement_stats: UserAchievementStatsTable;
    gift_codes: GiftCodesTable;
    gift_code_uses: GiftCodeUsesTable;
};


/*
 * Salons multi du Quizz : ce que le serveur envoie aux joueurs (services/quizzRooms.ts), partagé avec le site.
 */

export const ROOM_ROUNDS = [5, 7, 10] as const;
export type RoomRounds = typeof ROOM_ROUNDS[number];
// Match : première à atteindre ce nombre de victoires (1 : une seule partie)
export const ROOM_TARGETS = [1, 2, 3, 5] as const;
export type RoomTarget = typeof ROOM_TARGETS[number];
// Mise de chaque joueur, en crédits (0 : rien) ; plus basse que dans l'onglet Multijoueur, les réponses se cherchent en ligne
export const ROOM_BETS = [0, 50, 100, 200] as const;
export type RoomBet = typeof ROOM_BETS[number];
export type Proposal = { id: string; by: string; action: "add" | "remove"; topicId: string };

export type Stage = "intro" | "read" | "answer" | "reveal" | "break";

export type RankingEntry = { id: string; name: string; avatar: string | null; score: number; correct: number;
    // parties gagnées dans le match
    wins: number;
    // crédits gagnés ou perdus (null : pas de mise)
    credits: number | null;
};

export type RoomPhase = "hub" | "starting" | "playing";
// winners : gagnants du match (plusieurs : égalité, personne : aucun point) ; forfeit : les autres sont partis ;
// refunded : match arrêté avant la fin (mise à jour du site), mises rendues
export type RoomResult = {
    gameNo: number; themes: string[]; ranking: RankingEntry[]; target: RoomTarget; winners: string[]; bet: RoomBet; forfeit: boolean; refunded: boolean;
};

export type RoomMemberView = { id: string; name: string; avatar: string | null; level: number; online: boolean; wins: number; playing: boolean;
    // a accepté la mise de la prochaine partie
    staked: boolean;
};

export type RoomGameView = {
    round: number;
    rounds: number;
    stage: Stage;
    // match : parties gagnées par chacun, et numéro de la partie en cours ; « break » : pause entre deux parties
    target: RoomTarget;
    gameInMatch: number;
    wins: Record<string, number>;
    // crédits en jeu (0 : rien)
    pot: number;
    // début et fin de l'étape, à l'heure du serveur (voir serverNow)
    stageStart: number;
    stageEnd: number;
    // la question en cours (pas pendant l'intro) ; `correct` seulement à la révélation
    question: { question: string; answers: string[]; topic: string; correct: number | null } | null;
    // qui a déjà répondu à la question en cours
    answered: string[];
    // score de chaque joueur (questions révélées)
    scores: Record<string, number>;
    // à la révélation : réponse et points de chaque joueur sur cette question
    picks: Record<string, { index: number | null; points: number }> | null;
    // ma réponse à la question en cours (null : pas encore répondu ; undefined : je ne joue pas)
    mine: number | null | undefined;
};

export type RoomView = {
    code: string;
    version: number;
    serverNow: number;
    me: string;
    adminId: string;
    members: RoomMemberView[];
    themes: string[];
    rounds: RoomRounds;
    target: RoomTarget;
    bet: RoomBet;
    proposals: Proposal[];
    // hub : entre les parties ; starting : questions en cours de tirage ; playing : partie en cours
    phase: RoomPhase;
    game: RoomGameView | null;
    gameNo: number;
    lastResult: RoomResult | null;
};

export type RoomSummary = { code: string; adminName: string; members: number; playing: boolean };
export type RoomInvite = RoomSummary & { from: { name: string; avatar: string | null; level: number }; at: number };


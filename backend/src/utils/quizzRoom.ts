/*
 * Salons multi du Quizz : ce que le serveur envoie aux joueurs (services/quizzRooms.ts), partagé avec le site.
 */

export const ROOM_ROUNDS = [5, 7, 10] as const;
export type RoomRounds = typeof ROOM_ROUNDS[number];
export type Proposal = { id: string; by: string; action: "add" | "remove"; topicId: string };

export type Stage = "intro" | "read" | "answer" | "reveal";

export type RankingEntry = { id: string; name: string; avatar: string | null; score: number; correct: number };

export type RoomPhase = "hub" | "starting" | "playing";
export type RoomResult = { gameNo: number; themes: string[]; ranking: RankingEntry[] };

export type RoomMemberView = { id: string; name: string; avatar: string | null; level: number; online: boolean; wins: number; playing: boolean };

export type RoomGameView = {
    round: number;
    rounds: number;
    stage: Stage;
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
    proposals: Proposal[];
    // hub : entre les parties ; starting : questions en cours de tirage ; playing : partie en cours
    phase: RoomPhase;
    game: RoomGameView | null;
    gameNo: number;
    lastResult: RoomResult | null;
};

export type RoomSummary = { code: string; adminName: string; members: number; playing: boolean };
export type RoomInvite = RoomSummary & { from: { name: string; avatar: string | null; level: number }; at: number };


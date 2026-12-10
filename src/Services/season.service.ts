import {api} from "../api/api.ts";
import type {SeasonItemId} from "../../backend/src/utils/seasons.ts";

// Adresse de la page du passe de saison
export const SEASON_PATH = "/saison";

/*
 * Passe de saison (voir backend/src/utils/seasons.ts et backend/src/routes/Seasons.routes.ts).
 */

// Récompense remise pour un niveau atteint (item : null s'il était déjà à toi, remplacé par des crédits)
export interface GrantedSeasonReward {
    level: number;
    credits: number;
    spins: number;
    item: SeasonItemId | null;
}

export type SeasonPage =
    | { season: null }
    | {
    season: string;
    level: number;
    // XP de saison totale
    xp: number;
    // dernier niveau dont la récompense est remise
    rewardedLevel: number;
    // tours de roue gagnés en plus, pas encore utilisés
    bonusSpins: number;
    // solde après les récompenses remises (null en mode admin)
    credits: number | null;
    // récompenses remises par cet appel (niveaux atteints depuis la dernière visite)
    rewards: GrantedSeasonReward[];
};

export const seasonService = {
    current(signal?: AbortSignal): Promise<SeasonPage> {
        return api<SeasonPage>("/seasons/current", {method: "GET"}, signal);
    },
};

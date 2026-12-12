import {api} from "../api/api.ts";
import type {SeasonItemId} from "../../backend/src/utils/seasons.ts";

// Adresse de la page du passe de saison
export const SEASON_PATH = "/saison";

// Lancé après une récompense récupérée : le header relit la pastille du bouton de saison
export const SEASON_CLAIMED_EVENT = "jokr:season-claimed";

/*
 * Passe de saison (voir backend/src/utils/seasons.ts et backend/src/routes/Seasons.routes.ts).
 */

// Récompense remise pour un niveau atteint (item : null s'il était déjà à toi, remplacé par des crédits)
export interface GrantedSeasonReward {
    level: number;
    credits: number;
    spins: number;
    // tickets de la loterie de la semaine
    tickets: number;
    // XP du compte
    xp: number;
    item: SeasonItemId | null;
}

export type SeasonPage =
    | { season: null }
    | {
    season: string;
    level: number;
    // XP de saison totale
    xp: number;
    // niveaux dont la récompense est récupérée (le joueur clique dessus dans le passe)
    claimed: number[];
    // tours de roue gagnés en plus, pas encore utilisés
    bonusSpins: number;
    // solde (null en mode admin)
    credits: number | null;
};

// Après « récupérer » : la page à jour, et ce qui vient d'être récupéré
export type SeasonClaim = Extract<SeasonPage, { season: string }> & { rewards: GrantedSeasonReward[] };

// Un des 200 niveaux de saison (voir backend/src/utils/seasonLevels.ts)
export interface SeasonLevelSlot {
    slot: number;
    world: number;
    // place dans le monde, de 1 à 20 (20 : le boss)
    index: number;
    boss: boolean;
    // null : niveau caché (pas encore ouvert, les niveaux se font dans l'ordre)
    game: string | null;
    size: number | null;
    hints: number | null;
    done: boolean;
    bestMs: number | null;
    // jouable : monde ouvert et niveau d'avant réussi
    playable: boolean;
}

export type SeasonLevels =
    | { season: null }
    | {
    season: string;
    worlds: { world: number; open: boolean; done: number }[];
    slots: SeasonLevelSlot[];
    // jeux dont le joueur n'a pas fini le tutoriel (mode Niveaux)
    learn: string[];
};

export const seasonService = {
    levels(signal?: AbortSignal): Promise<SeasonLevels> {
        return api<SeasonLevels>("/seasons/levels", {method: "GET"}, signal);
    },

    current(signal?: AbortSignal): Promise<SeasonPage> {
        return api<SeasonPage>("/seasons/current", {method: "GET"}, signal);
    },

    // Récupère la récompense d'un niveau atteint (level absent : toutes celles qui attendent)
    claim(level?: number): Promise<SeasonClaim> {
        return api<SeasonClaim>("/seasons/claim", {
            method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(level === undefined ? {} : {level}),
        });
    },
};

import {api} from "../api/api.ts";
import type {GameStatus} from "../Models/gameResult.model.ts";
import type {MastermindAnswer, MastermindPuzzle} from "../Models/mastermind.model.ts";
import type {WordGameSettings} from "../Models/wordGames.model.ts";

const json = {"Content-Type": "application/json"};

export const mastermindService = {
    // nombres de pions, de couleurs et XP de chaque réglage
    getSettings: (signal?: AbortSignal): Promise<WordGameSettings> => api<WordGameSettings>("/mastermind/settings", {method: "GET"}, signal),

    generate: (size: number, colors: number): Promise<{ gameId: string; puzzle: MastermindPuzzle }> =>
        api("/mastermind/generate", {method: "POST", headers: json, body: JSON.stringify({size, amount: colors})}),

    getGame: (gameId: string): Promise<GameStatus<MastermindPuzzle>> =>
        api(`/mastermind/games/${encodeURIComponent(gameId)}`, {method: "GET"}),

    // une couleur par pion, de gauche à droite
    guess: (gameId: string, colors: number[]): Promise<MastermindAnswer> =>
        api<MastermindAnswer>("/mastermind/guess", {method: "POST", headers: json, body: JSON.stringify({gameId, colors})}),
};

import type {NextFunction, Request, Response} from "express";
import {maintenance, MAINTENANCE_MESSAGE} from "../services/maintenance.js";

// Requêtes qui lancent une nouvelle partie de puzzle : nouvelle grille, défi du jour (ou rejoué), défi d'un ami, nouveau salon multijoueur ou partie lancée dans un salon
const NEW_GAME = /^\/(?:sudoku\/generateSudoku|(?:binero|rikudo|tectonic|galaxies|shikaku|queens|trace)\/generate|daily\/[^/]+\/(?:start|replay\/[^/]+)|levels\/[^/]+\/\d+\/start|challenges\/[^/]+\/start|(?:multi|quizz)\/rooms(?:\/[^/]+\/start)?)\/?$/;

export const isNewGameRequest = (method: string, path: string): boolean => method === "POST" && NEW_GAME.test(path);

/*
 * Mode maintenance (services/maintenance.ts) : refuse les nouvelles parties (puzzles, multijoueur, salons du Quizz) avec un 503
 * et code « maintenance » (le site affiche le message). Les parties déjà commencées se valident normalement.
 * Placé sur le routeur de l'API, avant les routes des jeux.
 */
export function blockNewGames(req: Request, res: Response, next: NextFunction) {
    if (maintenance.blocksNewGames() && isNewGameRequest(req.method, req.path)) {
        res.status(503).json({status: "error", code: "maintenance", message: MAINTENANCE_MESSAGE});
        return;
    }
    next();
}

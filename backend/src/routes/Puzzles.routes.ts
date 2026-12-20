import {type NextFunction, type Request, type Response, Router} from "express";
import {asyncHandler} from "../AsyncRouteHandlerMiddleware.js";
import {peekUserId} from "../middleware/auth.js";
import {isGhost} from "../services/adminMode.js";
import {pauseClock, resumeClock, shownTime} from "../services/PuzzleStore.js";
import {puzzleSaves} from "../services/puzzleSaves.js";
import {routeParam} from "../utils/validation.js";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const GAME_PATH = /^\/(?:[a-z-]+\/games|puzzles)\/([^/]+)/;

/*
 * Placé avant les routes des jeux : une requête qui parle d'une partie (gameId dans l'adresse ou dans le corps) la remet
 * en mémoire si elle n'y est plus, et refuse la partie d'un autre joueur.
 */
export const restorePuzzle = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const body: unknown = req.body;
    const gameId = body && typeof body === "object" && "gameId" in body ? body.gameId : GAME_PATH.exec(req.path)?.[1];
    if (typeof gameId !== "string" || !UUID.test(gameId)) return next();
    const owner = (await puzzleSaves.find(gameId))?.game.userId;
    const userId = peekUserId(req);
    if (owner && owner !== userId) {
        res.status(userId ? 403 : 401).json({
            status: "error", message: userId ? "Cette partie est celle d'un autre joueur" : "Reconnecte-toi pour continuer cette partie",
        });
        return;
    }
    next();
});

/*
 * POST /puzzles/:gameId/clock { playing } → { elapsedMs } : signal de la page de jeu (voir PuzzleStore.ts),
 * toutes les 15 s tant qu'elle est affichée (playing: true), et quand le joueur la quitte (playing: false)
 */
const router = Router();

router.post("/:gameId/clock", asyncHandler(async (req: Request, res: Response) => {
    const gameId = routeParam(req.params, "gameId") ?? "";
    const found = UUID.test(gameId) ? await puzzleSaves.find(gameId) : undefined;
    if (!found) return void res.status(404).json({status: "error", message: "Partie introuvable ou expirée"});
    const {game} = found;
    // partie libre : elle est au joueur connecté qui la joue
    const userId = peekUserId(req);
    if (userId && !game.userId && !isGhost(userId)) game.userId = userId;
    if (req.body?.playing === false) pauseClock(game);
    else resumeClock(game);
    await puzzleSaves.save(gameId, found);
    res.status(200).json({status: "ok", data: {elapsedMs: shownTime(game)}});
}));

export default router;

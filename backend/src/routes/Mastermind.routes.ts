import {Router} from "express";
import {pool} from "../db/pool.js";
import {createDb} from "../db/kysely.js";
import {createMastermindController} from "../controllers/Mastermind.controller.js";
import {ProgressionService} from "../services/Progression.service.js";
import {GamesService} from "../services/Games.service.js";
import {GamesRepository} from "../repository/Games.repository.js";
import {createDailyService} from "../services/daily.js";
import {optionalAuth} from "../middleware/auth.js";

const router = Router();
const db = createDb(pool);
const controller = createMastermindController(new ProgressionService(db), new GamesService(new GamesRepository(db)), createDailyService(db));

// GET /mastermind/settings (pions, couleurs et XP associée)
router.get("/settings", controller.settings);
// POST /mastermind/generate { size: pions, amount: couleurs }
router.post("/generate", controller.generate);
// GET /mastermind/games/:gameId (reprendre une partie en cours)
router.get("/games/:gameId", controller.status);
// POST /mastermind/guess { gameId, colors } (connecté = XP enregistrée à la victoire, invité = simple vérification)
router.post("/guess", optionalAuth, controller.guess);

export default router;

import {config} from "./config.js"; // en premier : charge le .env et vérifie les secrets
import express from "express";
import cors from "cors";
import {join} from "node:path";
import {readFileSync} from "node:fs";
import {renderPage, robotsTxt, sitemapXml} from "./utils/seo.js";
import gamesRoutes from "./routes/Games.routes.js";
import usersRoutes from "./routes/Users.routes.js";
import GameStatsRoutes from "./routes/GameStatsRoutes.js";
import sudokuRoutes from "./routes/Sudoku.routes.js";
import bineroRoutes from "./routes/Binero.routes.js";
import rikudoRoutes from "./routes/Rikudo.routes.js";
import tectonicRoutes from "./routes/Tectonic.routes.js";
import galaxiesRoutes from "./routes/Galaxies.routes.js";
import shikakuRoutes from "./routes/Shikaku.routes.js";
import queensRoutes from "./routes/Queens.routes.js";
import traceRoutes from "./routes/Trace.routes.js";
import coloriaRoutes from "./routes/Coloria.routes.js";
import tuyauxRoutes from "./routes/Tuyaux.routes.js";
import liensRoutes from "./routes/Liens.routes.js";
import bouchonRoutes from "./routes/Bouchon.routes.js";
import paturagesRoutes from "./routes/Paturages.routes.js";
import boucleRoutes from "./routes/Boucle.routes.js";
import demineurRoutes from "./routes/Demineur.routes.js";
import mastermindRoutes from "./routes/Mastermind.routes.js";
import {devimotRoutes, echelleRoutes, motsACaserRoutes, motsMelesRoutes} from "./routes/WordGames.routes.js";
import levelsRoutes from "./routes/Levels.routes.js";
import dailyRoutes from "./routes/Daily.routes.js";
import leaderboardRoutes from "./routes/Leaderboard.routes.js";
import statsRoutes from "./routes/Stats.routes.js";
import notificationsRoutes from "./routes/Notifications.routes.js";
import friendsRoutes from "./routes/Friends.routes.js";
import challengesRoutes from "./routes/Challenges.routes.js";
import socialRoutes from "./routes/Social.routes.js";
import shopRoutes from "./routes/Shop.routes.js";
import feedbackRoutes from "./routes/Feedback.routes.js";
import quizzRoutes from "./routes/Quizz.routes.js";
import quizzRoomsRoutes from "./routes/QuizzRooms.routes.js";
import casinoRoutes from "./routes/Casino.routes.js";
import adsRoutes from "./routes/Ads.routes.js";
import {NotificationsRepository} from "./repository/Notifications.repository.js";
import playersRoutes from "./routes/Players.routes.js";
import achievementsRoutes from "./routes/Achievements.routes.js";
import multiRoutes from "./routes/Multi.routes.js";
import adventRoutes from "./routes/Advent.routes.js";
import seasonsRoutes from "./routes/Seasons.routes.js";
import recapRoutes from "./routes/Recap.routes.js";
import giftCodesRoutes from "./routes/GiftCodes.routes.js";
import {achievements} from "./services/achievements/index.js";
import {peekUserId} from "./middleware/auth.js";
import {tracker} from "./services/tracker.js";
import {pool} from "./db/pool.js";
import {migrate} from "./db/migrate.js";
import {createDb} from "./db/kysely.js";
import {createDailyService} from "./services/daily.js";
import {startDailyScheduler} from "./services/dailyScheduler.js";
import {startRouletteScheduler} from "./services/rouletteScheduler.js";
import {startLotteryScheduler} from "./services/lotteryScheduler.js";
import {LotteryRepository} from "./repository/Lottery.repository.js";
import {LiveRouletteRepository} from "./repository/LiveRoulette.repository.js";
import {PushRepository} from "./repository/Push.repository.js";
import {startPushDispatcher} from "./services/pushDispatcher.js";
import {startNotificationStream} from "./services/notificationStream.js";
import {StreakRepository} from "./repository/Streak.repository.js";
import {startStreakScheduler} from "./services/streakScheduler.js";
import {SeasonsRepository} from "./repository/Seasons.repository.js";
import {startSeasonScheduler} from "./services/seasonScheduler.js";
import {RecapRepository} from "./repository/Recap.repository.js";
import {startRecapScheduler} from "./services/recapScheduler.js";
import adminModeRoutes from "./routes/AdminMode.routes.js";
import maintenanceRoutes from "./routes/Maintenance.routes.js";
import {blockNewGames} from "./middleware/maintenance.js";
import puzzlesRoutes, {restorePuzzle} from "./routes/Puzzles.routes.js";
import {startPuzzleSavesCleanup} from "./services/puzzleSaves.js";
import {createPokerBank} from "./services/pokerBank.js";
import {loadAdminModes} from "./services/adminMode.js";
import {createMovedHandlers, TEST_BADGE} from "./middleware/moved.js";

/*
 * Point d'entrée de l'API backend
 * - Configure express, CORS et parsing JSON
 * - Monte les routers sous API_PREFIX (vide en dev, /api dans l'image Docker)
 * - Dans l'image Docker : applique les migrations puis sert aussi le front compilé (STATIC_DIR)
 * - Un handler d'erreur global minimal capture et logge les erreurs
 */
const app = express();

app.set("trust proxy", config.trustProxy);
app.disable("x-powered-by");

// ads.txt (exigé par AdSense) : déclare le compte AdSense autorisé à vendre les pubs du site.
// AdSense le cherche sur le domaine principal (ebasson.fr) : voir REDIRECT_HOSTS juste dessous.
if (config.ads.client) {
	const adsTxt = `google.com, ${config.ads.client.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n`;
	app.get("/ads.txt", (_req, res) => {
		res.type("text/plain").setHeader("Cache-Control", "public, max-age=86400");
		res.send(adsTxt);
	});
}

// Autres domaines qui arrivent sur ce serveur (REDIRECT_HOSTS, ex. ebasson.fr) : tout est renvoyé vers APP_URL,
// sauf ads.txt, servi juste au-dessus
if (config.redirectHosts.size > 0 && config.appUrl) {
	app.use((req, res, next) => {
		if (!config.redirectHosts.has(req.hostname.toLowerCase())) return next();
		res.redirect(301, `${config.appUrl}${req.originalUrl}`);
	});
}

// Site déménagé (MOVED_TO) : page « JokR change d'adresse ! » pour tout le monde, sauf l'accès test (voir middleware/moved.ts)
const moved = config.moved && createMovedHandlers({...config.moved, jwtSecret: config.jwtSecret, apiPrefix: config.apiPrefix});
if (moved) {
	app.use(moved.routes);
	app.use(moved.gate);
}

app.use(express.json()); // parse le JSON des requêtes

// CORS configuré via la variable d'environnement CORS_ORIGIN (ex: http://localhost:5173)
app.use(cors({ origin: config.corsOrigin }));

const api = express.Router();

// Route de healthcheck
api.get("/ping", (_req, res) => {
	res.status(200).json({status: "ok", message: "pong"});
});

// Statistiques : dernière activité des joueurs connectés
api.use(tracker.activity);
// Succès : dates, séries de jours et temps passé sur le site (sans jamais bloquer la requête)
api.use((req, _res, next) => {
	achievements.noteActivity(peekUserId(req));
	next();
});

// Mise à jour en préparation : plus de nouvelle partie de puzzle (voir services/maintenance.ts)
api.use(blockNewGames);
api.use("/maintenance", maintenanceRoutes);
// Parties de puzzle en cours : remises en mémoire depuis la base, et chrono (voir services/puzzleSaves.ts)
api.use(restorePuzzle);
api.use("/puzzles", puzzlesRoutes);

// Montage des routes (les routers gèrent leurs propres chemins relatifs)
api.use("/games", gamesRoutes);
api.use("/users/me/admin-mode", adminModeRoutes);
api.use("/users", usersRoutes);
api.use("/gameStats", GameStatsRoutes);
api.use("/sudoku", sudokuRoutes);
api.use("/binero", bineroRoutes);
api.use("/rikudo", rikudoRoutes);
api.use("/tectonic", tectonicRoutes);
api.use("/galaxies", galaxiesRoutes);
api.use("/shikaku", shikakuRoutes);
api.use("/queens", queensRoutes);
api.use("/trace", traceRoutes);
api.use("/coloria", coloriaRoutes);
api.use("/tuyaux", tuyauxRoutes);
api.use("/liens", liensRoutes);
api.use("/bouchon", bouchonRoutes);
api.use("/paturages", paturagesRoutes);
api.use("/boucle", boucleRoutes);
api.use("/demineur", demineurRoutes);
api.use("/mastermind", mastermindRoutes);
api.use("/devimot", devimotRoutes);
api.use("/echelle", echelleRoutes);
api.use("/mots-meles", motsMelesRoutes);
api.use("/mots-a-caser", motsACaserRoutes);
api.use("/levels", levelsRoutes);
api.use("/daily", dailyRoutes);
api.use("/leaderboard", leaderboardRoutes);
api.use("/stats", statsRoutes);
api.use("/notifications", notificationsRoutes);
api.use("/friends", friendsRoutes);
api.use("/challenges", challengesRoutes);
api.use("/social", socialRoutes);
api.use("/shop", shopRoutes);
api.use("/feedback", feedbackRoutes);
api.use("/quizz/rooms", quizzRoomsRoutes);
api.use("/quizz", quizzRoutes);
api.use("/casino", casinoRoutes);
api.use("/ads", adsRoutes);
api.use("/players", playersRoutes);
api.use("/achievements", achievementsRoutes);
api.use("/multi", multiRoutes);
api.use("/advent", adventRoutes);
api.use("/seasons", seasonsRoutes);
api.use("/recap", recapRoutes);
api.use("/gift-codes", giftCodesRoutes);

if (config.apiPrefix) {
	// Route d'API inconnue : réponse JSON plutôt que la page du front
	api.use((_req, res) => {
		res.status(404).json({status: "error", message: "Route introuvable"});
	});
}

app.use(config.apiPrefix || "/", api);

if (config.staticDir) {
	const staticDir = config.staticDir;
	// Fichiers de assets/ : leur nom change à chaque build, ils peuvent être gardés en cache longtemps
	app.use("/assets", express.static(join(staticDir, "assets"), {immutable: true, maxAge: "1y", fallthrough: false}));
	app.use(express.static(staticDir, {index: false, maxAge: "1h"}));
	// Adresse publique du site, pour les liens absolus (aperçu Discord, Google)
	const siteOrigin = (req: express.Request) => config.appUrl || `${req.protocol}://${req.get("host")}`;
	app.get("/robots.txt", (req, res) => {
		res.type("text/plain").setHeader("Cache-Control", "public, max-age=86400");
		res.send(robotsTxt(siteOrigin(req)));
	});
	app.get("/sitemap.xml", (req, res) => {
		res.type("application/xml").setHeader("Cache-Control", "public, max-age=86400");
		res.send(sitemapXml(siteOrigin(req)));
	});
	// Toutes les autres pages : l'application React (React Router gère l'adresse), avec le titre et l'aperçu de la page
	const indexHtml = readFileSync(join(staticDir, "index.html"), "utf8");
	app.get("/{*page}", (req, res) => {
		res.setHeader("Cache-Control", "no-cache");
		const html = renderPage(indexHtml, req.path, siteOrigin(req), req.query, config.ads.client);
		res.type("html").send(moved ? html.replace("</body>", `${TEST_BADGE}</body>`) : html);
	});
}

// error handler minimal — capture les erreurs qui remontent via next(err)
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    void _next; // explicit mark as used to satisfy linters
	// Fichier statique introuvable (ex: ancien /assets après une mise à jour)
	if (typeof err === "object" && err !== null && "status" in err && err.status === 404) {
		res.status(404).end();
		return;
	}
	console.error(err);
	// renvoie une réponse standardisée
	res.status(500).json({status: "error", message: "Erreur interne du serveur, réessaie plus tard"});
});

if (config.migrationsDir) {
	await migrate(pool, config.migrationsDir);
}

// Joueurs en mode admin (gardés en mémoire, voir services/adminMode.ts)
await loadAdminModes(createDb(pool));

// Parties pour des crédits coupées par l'arrêt du serveur : chacun récupère ses crédits
const pokerRefunds = await createPokerBank(createDb(pool)).refundAll();
if (pokerRefunds > 0) console.log(`Multijoueur : ${pokerRefunds} mise(s) rendue(s) après l'arrêt du serveur`);

const server = app.listen(config.port, () => {
	console.log(`🚀 Server running on http://localhost:${config.port}`);
});

// Défis du jour : générés au démarrage s'ils manquent, puis chaque nuit à minuit (heure de Paris)
// À minuit, les défis de la veille se terminent : chaque joueur reçoit ses places finales en notification
const notifications = new NotificationsRepository(createDb(pool));
startDailyScheduler(createDailyService(createDb(pool)), console.log, async date => {
	const sent = await notifications.createDailyResults(date);
	// succès des places finales (classements, « Lanterne rouge »…)
	await achievements.closeDay(date);
	return sent;
});
// Roulette en direct : tirage et paiement de chaque tour, même quand personne ne joue
startRouletteScheduler(new LiveRouletteRepository(createDb(pool)));
// Loteries du Hasard : tirages du jour, de la semaine et du mois, à 23 h 59 (heure de Paris)
startLotteryScheduler(new LotteryRepository(createDb(pool)));
// Fin des saisons : à minuit, les récompenses du passe pas récupérées sont données (avec une notification)
startSeasonScheduler(new SeasonsRepository(createDb(pool)));
// Récap de l'année : le 1er janvier à minuit, chaque joueur qui a joué dans l'année est prévenu
startRecapScheduler(new RecapRepository(createDb(pool), async id => id));
// Parties de puzzle abandonnées : effacées de la base au bout d'un mois
startPuzzleSavesCleanup();
// Notifications en direct : les onglets ouverts sont prévenus dès qu'une notification arrive
const stopNotificationStream = startNotificationStream(pool);
// Notifications push : envoie aux appareils abonnés ce qui arrive dans la cloche (si les clés sont configurées)
// (pas sur un serveur déménagé : sa base n'est plus qu'une copie de test, ses notifications iraient aux vrais joueurs)
if (config.push && !moved) {
	startPushDispatcher(new PushRepository(createDb(pool)), config.push);
	// Flamme : rappel à 17 h 30 pour les joueurs qui n'ont pas encore fait de grille
	startStreakScheduler(new StreakRepository(createDb(pool)));
}

// Arrêt propre (docker stop envoie SIGTERM)
for (const signal of ["SIGTERM", "SIGINT"] as const) {
	process.on(signal, () => {
		console.log(`${signal} reçu, arrêt du serveur`);
		stopNotificationStream();
		server.close(() => void pool.end().finally(() => process.exit(0)));
		setTimeout(() => process.exit(0), 5000).unref();
	});
}

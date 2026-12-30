/**
 * Composant racine de l'application JokR
 *
 * Ce composant définit toutes les routes de l'application :
 * - / : Page d'accueil avec la liste des jeux disponibles
 * - /playgame/:gameCode : Page de jeu (dynamique selon le code du jeu)
 * - /login : Page de connexion
 * - /register : Page d'inscription
 * - /auth/callback/:provider : Retour de Google / Discord (connexion, choix du pseudo, liaison)
 * - /lier : valide dans le navigateur le code affiché par JokR dans un lanceur (itch.io…), voir DeviceLoginPanel
 * - /profile : Profil du joueur connecté
 * - /hasard : Onglet des jeux de hasard (à venir)
 * - /nouveautes : Nouveautés (CHANGELOG.md) ; le numéro de version est en bas à droite
 * - /credits : Crédits et sources (sons, photos, icônes, données et logiciels faits par d'autres)
 * - /quizz : Quizz, deux entrées : /quizz/solo (choix des thèmes) puis /quizz/solo/jouer?themes=… (time attack), et
 *   /quizz/multi (salons entre amis) puis /quizz/salon/:code (un salon, le lien partagé) ;
 *   /quizz/:topicId : fiche d'un thème ; /quizz/creer : créer un thème (brouillons) ; /quizz/duel/:duelId : un ancien
 *   duel, jouable jusqu'à sa fin ; anciennes adresses (/quizz/:topicId/solo|duel, /quizz/categorie, /quizz/custom) redirigées
 * - /multijoueur : Multijoueur (jeux à plusieurs dans un salon à code) ; /multijoueur/:code : un salon (le lien partagé)
 * - /recap : récap de l'année en cartes à jouer (ouvert le 1er janvier, voir Components/Recap)
 * - /social : Social (amis, chat, défis) — maquette pour l'instant
 * - /succes : Succès (popups de déblocage : AchievementToasts, sur toutes les pages)
 * - /admin : console d'administration (statistiques, modération, mise à jour ; voir Components/Admin)
 * - * : Page 404 pour les routes inexistantes
 */

import "./App.css";
import GameList from "./Components/GameList/GameList.tsx";
import {Navigate, Route, Routes, useLocation, useNavigationType} from "react-router-dom";
import {useEffect, useRef} from "react";
import {pageMeta} from "../backend/src/utils/seoPages.ts";
import MaintenanceScreen from "./Components/Maintenance/MaintenanceScreen.tsx";
import {markSent, showsUpdateScreen, useMaintenance} from "./Services/maintenance.ts";
import UpdateNotice from "./Components/Maintenance/UpdateNotice.tsx";
import SmallScreen from "./Components/SmallScreen/SmallScreen.tsx";
import InstallApp from "./Components/SmallScreen/InstallApp.tsx";
import {isTouchOnly, useSmallScreen} from "./Services/useSmallScreen.ts";
import {isInstalledApp, screenAccess} from "./Services/installApp.ts";
import {useAuth} from "./Context/authContext.ts";
import {isCasinoGameRoute, isGameRoute} from "./Services/routes.ts";
import PlayGame from "./Components/PlayGame/PlayGame.tsx";
import LevelsMap from "./Components/Levels/LevelsMap.tsx";
import LevelPlay from "./Components/Levels/LevelPlay.tsx";
import Login from "./Components/UserSection/Login/Login.tsx";
import Register from "./Components/UserSection/Register/Register.tsx";
import OAuthCallback from "./Components/UserSection/OAuthCallback/OAuthCallback.tsx";
import LinkDevicePage from "./Components/UserSection/DeviceLogin/LinkDevicePage.tsx";
import {LINK_PATH} from "./Services/deviceLogin.service.ts";
import Header from "./Components/Header/Header.tsx";
import GameExitBar from "./Components/GameExit/GameExitBar.tsx";
import Profile from "./Components/UserSection/Profile/Profile.tsx";
import "./Components/PuzzleUI/BoardTheme.scss";
import NotFound from "./Components/NotFound/NotFound.tsx";
import Leaderboard from "./Components/Leaderboard/Leaderboard.tsx";
import DailyHistory from "./Components/DailyHistory/DailyHistory.tsx";
import Changelog from "./Components/Changelog/Changelog.tsx";
import PrivacyPage from "./Components/Privacy/PrivacyPage.tsx";
import CreditsPage from "./Components/Credits/CreditsPage.tsx";
import Hasard from "./Components/Hasard/Hasard.tsx";
import AppFooter from "./Components/AppFooter/AppFooter.tsx";
import AdminRoutes, {LegacyStatsRedirect} from "./Components/Admin/AdminRoutes.tsx";
import PlayerProfile from "./Components/PlayerProfile/PlayerProfile.tsx";
import QuizzPage from "./Components/Quizz/QuizzPage.tsx";
import QuizzSolo from "./Components/Quizz/QuizzSolo.tsx";
import QuizzAttack from "./Components/Quizz/QuizzAttack.tsx";
import QuizzMulti from "./Components/Quizz/QuizzMulti.tsx";
import QuizzRoom from "./Components/Quizz/QuizzRoom.tsx";
import QuizzLegacy from "./Components/Quizz/QuizzLegacy.tsx";
import QuizzTopicPage from "./Components/Quizz/QuizzTopicPage.tsx";
import QuizzCreatePage from "./Components/Quizz/QuizzCreatePage.tsx";
import QuizzDuelPage from "./Components/Quizz/QuizzDuelPage.tsx";
import SocialPage from "./Components/Social/SocialPage.tsx";
import MultiPage from "./Components/Multi/MultiPage.tsx";
import RoomPage from "./Components/Multi/RoomPage.tsx";
import FriendChallengePage from "./Components/FriendChallenge/FriendChallengePage.tsx";
import ShopPage from "./Components/Shop/ShopPage.tsx";
import CustomizePage from "./Components/Customize/CustomizePage.tsx";
import AdventPage from "./Components/Advent/AdventPage.tsx";
import {ADVENT_PATH} from "./Services/advent.service.ts";
import RecapPage from "./Components/Recap/RecapPage.tsx";
import {RECAP_PATH} from "./Services/recap.service.ts";
import SeasonPage from "./Components/Season/SeasonPage.tsx";
import SeasonLevelsMap from "./Components/Season/SeasonLevelsMap.tsx";
import SeasonLevelPlay from "./Components/Season/SeasonLevelPlay.tsx";
import {SEASON_PATH} from "./Services/season.service.ts";
import SiteBackground from "./Components/Shop/SiteBackground.tsx";
import FeedbackButton from "./Components/Feedback/FeedbackButton.tsx";
import FeedbackPage from "./Components/Feedback/FeedbackPage.tsx";
import PlinkoPage from "./Components/Hasard/Plinko/PlinkoPage.tsx";
import RoulettePage from "./Components/Hasard/Roulette/RoulettePage.tsx";
import LotteryPage from "./Components/Hasard/Lottery/LotteryPage.tsx";
import SlotsList from "./Components/Hasard/Slots/SlotsList.tsx";
import SlotMachinePage from "./Components/Hasard/Slots/SlotMachinePage.tsx";
import BlackjackPage from "./Components/Hasard/Blackjack/BlackjackPage.tsx";
import KenoPage from "./Components/Hasard/Keno/KenoPage.tsx";
import PokerPage from "./Components/Hasard/Poker/PokerPage.tsx";
import AchievementsPage from "./Components/Achievements/AchievementsPage.tsx";
import AchievementToasts from "./Components/Achievements/AchievementToasts.tsx";
import "./Components/Hasard/CasinoMobile.scss";

/**
 * Composant principal qui gère le routing de l'application
 * @returns JSX du composant App avec toutes les routes définies
 */
function App() {
    // Pages de jeu : sur téléphone, l'app occupe exactement l'écran (pas de défilement pendant une partie)
    const {pathname} = useLocation();
    // Mise à jour activée (ou serveur qui redémarre) : le site entier est remplacé par l'écran de mise à jour,
    // une fois la partie en cours finie (voir Services/maintenance.ts). Exception : un administrateur sur /admin
    // (adresse tapée à la main), pour pouvoir rouvrir.
    const site = useMaintenance();
    const {isAdmin, isLoggedIn, username} = useAuth();
    // sur /admin, on attend le profil (sinon on ne sait pas encore si le joueur est administrateur)
    const profileLoading = isLoggedIn && username === null;
    // la connexion reste ouverte (un administrateur déconnecté doit pouvoir revenir sur /admin)
    const loginPage = pathname === "/login" || pathname.startsWith("/auth/callback");
    const updateScreen = showsUpdateScreen(site, loginPage || ((pathname.startsWith("/admin") || pathname.startsWith("/stats")) && (isAdmin || profileLoading)));
    useEffect(() => {
        if (updateScreen && site.on) markSent();
    }, [updateScreen, site.on]);
    const inGame = isGameRoute(pathname);
    const smallScreen = useSmallScreen();

    // Nouvelle page : on repart du haut (sinon on garde la position de la page précédente, ex. le lien
    // Nouveautés tout en bas sur téléphone). Retour arrière / avant : le navigateur garde sa position.
    // Même page avec une autre fin d'adresse (fiche d'un objet de la boutique, ?objet=…) : on ne bouge pas.
    const navigationType = useNavigationType();
    const lastPathname = useRef(pathname);
    useEffect(() => {
        if (lastPathname.current !== pathname && navigationType !== "POP") window.scrollTo(0, 0);
        lastPathname.current = pathname;
    }, [pathname, navigationType]);

    // Titre de l'onglet et description de la page (le serveur les écrit déjà au premier chargement)
    useEffect(() => {
        const meta = pageMeta(pathname);
        document.title = meta.title;
        document.querySelector('meta[name="description"]')?.setAttribute("content", meta.description);
    }, [pathname]);

    // Téléphone, tablette ou fenêtre trop étroite : écran dédié, ou page d'installation quand l'app est disponible.
    // Sauf pour valider le code d'un lanceur (/lier), qui peut se faire depuis un téléphone, et la connexion qui y mène.
    const linkFlow = loginPage || pathname === "/register" || pathname === LINK_PATH;
    const access = linkFlow ? "site" : screenAccess(smallScreen, isTouchOnly(), isInstalledApp());
    if (access === "install") return <InstallApp/>;
    if (access === "small") return <SmallScreen/>;
    if (updateScreen) return <MaintenanceScreen/>;

    return (
        <div className={`app-root ${inGame ? "in-game" : ""} ${isCasinoGameRoute(pathname) ? "casino-game" : ""}`}>
            <SiteBackground/>
            <Header/>
            {/* Pendant une partie, le header est caché : cette barre permet de quitter la partie */}
            <GameExitBar/>
            <AchievementToasts/>
            <UpdateNotice site={site}/>
            <Routes>
                <Route path="/" element={<GameList/>}/>
                <Route path="/playgame/:gameCode" element={<PlayGame/>}/>
                <Route path="/niveaux/:gameCode" element={<LevelsMap/>}/>
                <Route path="/niveaux/:gameCode/:level" element={<LevelPlay/>}/>
                {/* key : changer de défi (Sudoku → Binero) remonte une page neuve */}
                <Route path="/defi" element={<DailyHistory/>}/>
                <Route path="/defi/:gameCode" element={<PlayGame daily key="defi"/>}/>
                {/* Défi d'un jour passé, rejoué hors classement */}
                <Route path="/defi/:gameCode/:date" element={<PlayGame daily key="defi-rejoue"/>}/>
                <Route path="/login" element={<Login/>}/>
                <Route path="/register" element={<Register/>}/>
                <Route path="/auth/callback/:provider" element={<OAuthCallback/>}/>
                <Route path={LINK_PATH} element={<LinkDevicePage/>}/>
                <Route path="/profile" element={<Profile/>}/>
                <Route path="/classements" element={<Leaderboard/>}/>
                <Route path="/nouveautes" element={<Changelog/>}/>
                <Route path="/confidentialite" element={<PrivacyPage/>}/>
                <Route path="/credits" element={<CreditsPage/>}/>
                <Route path={ADVENT_PATH} element={<AdventPage/>}/>
                <Route path={RECAP_PATH} element={<RecapPage/>}/>
                <Route path={SEASON_PATH} element={<SeasonPage/>}/>
                <Route path={`${SEASON_PATH}/niveaux`} element={<SeasonLevelsMap/>}/>
                <Route path={`${SEASON_PATH}/niveaux/:slot`} element={<SeasonLevelPlay/>}/>
                <Route path="/hasard" element={<Hasard/>}/>
                <Route path="/hasard/plinko" element={<PlinkoPage/>}/>
                <Route path="/hasard/roulette" element={<RoulettePage/>}/>
                <Route path="/hasard/loterie" element={<LotteryPage/>}/>
                <Route path="/hasard/machines" element={<SlotsList/>}/>
                <Route path="/hasard/machines/:id" element={<SlotMachinePage/>}/>
                <Route path="/hasard/blackjack" element={<BlackjackPage/>}/>
                <Route path="/hasard/keno" element={<KenoPage/>}/>
                <Route path="/hasard/poker" element={<PokerPage/>}/>
                <Route path="/quizz" element={<QuizzPage/>}/>
                {/* Créer un thème : mes thèmes, puis l'éditeur (nouveau ou brouillon à reprendre) */}
                <Route path="/quizz/creer" element={<QuizzCreatePage/>}/>
                <Route path="/quizz/creer/:themeId" element={<QuizzCreatePage/>}/>
                <Route path="/quizz/duel/:duelId" element={<QuizzDuelPage/>}/>
                <Route path="/quizz/solo" element={<QuizzSolo/>}/>
                <Route path="/quizz/solo/jouer" element={<QuizzAttack/>}/>
                <Route path="/quizz/multi" element={<QuizzMulti/>}/>
                {/* key : passer d'un salon à l'autre remonte une page neuve */}
                <Route path="/quizz/salon/:code" element={<QuizzRoomKeyed/>}/>
                <Route path="/quizz/categorie" element={<Navigate to="/quizz/solo" replace/>}/>
                <Route path="/quizz/custom" element={<Navigate to="/quizz/solo" replace/>}/>
                <Route path="/quizz/:topicId" element={<QuizzTopicPage/>}/>
                <Route path="/quizz/:topicId/:mode" element={<QuizzLegacy/>}/>
                <Route path="/multijoueur" element={<MultiPage/>}/>
                {/* key : passer d'un salon à l'autre remonte une page neuve */}
                <Route path="/multijoueur/:code" element={<RoomPageKeyed/>}/>
                <Route path="/social" element={<SocialPage/>}/>
                <Route path="/retour" element={<FeedbackPage/>}/>
                {/* Boutique : une seule page, la catégorie (et l'objet pour les jetons) vient de l'adresse */}
                <Route path="/boutique/:section?/:set?" element={<ShopPage/>}/>
                <Route path="/personnaliser" element={<CustomizePage/>}/>
                <Route path="/succes" element={<AchievementsPage/>}/>
                {/* Console d'administration (ancienne adresse /stats redirigée) */}
                <Route path="/admin/*" element={<AdminRoutes/>}/>
                <Route path="/stats" element={<LegacyStatsRedirect/>}/>
                {/* Profil public d'un joueur (depuis les classements) */}
                <Route path="/joueur/:username" element={<PlayerProfile/>}/>
                {/* Défi d'un·e ami·e : sa grille, à faire à son tour */}
                <Route path="/defi-ami/:id" element={<FriendChallengePage/>}/>
                <Route path="*" element={<NotFound/>}/>
            </Routes>
            <FeedbackButton/>
            <AppFooter/>
        </div>
    );
}

// Un salon par code : changer de salon repart de zéro
function RoomPageKeyed() {
    const {pathname} = useLocation();
    return <RoomPage key={pathname}/>;
}

function QuizzRoomKeyed() {
    const {pathname} = useLocation();
    return <QuizzRoom key={pathname}/>;
}

export default App;

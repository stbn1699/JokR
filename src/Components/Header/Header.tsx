/**
 * Composant Header - Barre de navigation principale
 *
 * Affiche en haut de chaque page :
 * - Le logo JokR (cliquable pour retourner à l'accueil)
 * - Au centre, les catégories de jeux seulement : Puzzle (accueil, défis du jour compris), Hasard, Quizz, Multijoueur et Social.
 *   Un point orange sur Puzzle tant que le joueur n'a pas fini les défis du jour, et sur Hasard tant qu'il n'a pas
 *   lancé la roue du jour. Sur Social, tant qu'un message d'ami·e n'est pas lu.
 * - Pendant une saison, le bouton du passe de saison (pastille tant qu'une récompense attend d'être récupérée).
 * - Connecté : niveau (étoile bleue + petite barre d'XP), crédits (vers la boutique ; au survol, « Obtenir plus de
 *   crédits » contre une pub), Calendrier de l'avent (du 1er au 25 décembre 2026), Classement et Boutique en
 *   icônes (et Administration pour les administrateurs), cloche des notifications, puis l'icône de profil (contour selon le niveau) qui ouvre le menu du
 *   compte (profil, personnaliser, nouveautés, retours, mode admin et stats ; voir ProfileMenu)
 * - Invité : icône pour aller à la page de connexion
 *
 * Pendant une partie (page de jeu, voir gameExit, ou partie dans un salon multijoueur, voir gameFocus), il est caché :
 * pas de clic par mégarde ni de distraction ; GameExitBar (ou la barre du salon) permet de quitter la partie.
 * Il reste monté (popup « Nouvelle couleur », progression), simplement invisible.
 *
 * Hors des pages Puzzle (/) et Hasard (/hasard), il s'efface quand on descend dans la page et revient dès qu'on
 * remonte (voir useHideOnScroll).
 *
 * Sur téléphone (useMobileLayout) : header sur une ligne (logo, flamme, crédits, cloche, profil), le même partout ;
 * les catégories et la saison passent dans la barre du bas (BottomNav), les classements, la boutique, le calendrier
 * de l'avent et l'administration dans le menu du profil. Pas plus de choses sur cette ligne : à 320 px, elle est pleine.
 *
 * Les infos viennent de l'AuthContext : le header se met à jour dès qu'elles changent.
 */

import "./Header.scss"
import {FaChartBar, FaCoins, FaGift, FaShoppingBag, FaSnowflake, FaStar, FaTrophy, FaUser} from "react-icons/fa";
import {SEASON_CLAIMED_EVENT, SEASON_PATH, seasonService} from "../../Services/season.service.ts";
import {pendingLevels} from "../../../backend/src/utils/seasons.ts";
import {currentSeason} from "../../Services/seasons.ts";
import NotificationBell from "../Notifications/NotificationBell.tsx";
import {Link, useLocation, useNavigate} from "react-router-dom";
import {useAuth} from "../../Context/authContext.ts";
import {xpToNextLevel} from "../../Services/leveling.ts";
import {gameExit, isCasinoGameRoute, isGameRoute} from "../../Services/routes.ts";
import {useGameFocusActive} from "../../Services/gameFocus.ts";
import {useHeaderProgress} from "./useHeaderProgress.ts";
import {useHideOnScroll} from "./useHideOnScroll.ts";
import {createPortal} from "react-dom";
import {useTierUp} from "../Avatar/useTierUp.ts";
import TierUpPopup from "../Avatar/TierUpPopup.tsx";
import LevelBubble from "../Avatar/LevelBubble.tsx";
import ProfileMenu from "./ProfileMenu.tsx";
import BottomNav from "./BottomNav.tsx";
import {useMobileLayout} from "../../Services/useSmallScreen.ts";
import AdRewardButton from "../Ads/AdRewardButton.tsx";
import StreakFlame from "../Streak/StreakFlame.tsx";
import {useEffect, useRef, useState} from "react";
import {dailyService} from "../../Services/daily.service.ts";
import {casinoService, WHEEL_SPUN_EVENT} from "../../Services/casino.service.ts";
import {formatCredits, fullCredits} from "../../Services/credits.ts";
import {SOCIAL_READ_EVENT, socialService} from "../../Services/social.service.ts";
import {ADVENT_OPENED_EVENT, ADVENT_PATH, adventPending, adventService} from "../../Services/advent.service.ts";

// Catégories de jeux (au centre du header) ; `match` dit si une adresse appartient à l'onglet ;
// `admin` : onglet en test, visible des administrateurs seulement
// Les défis du jour (/defi) font partie des puzzles
const TABS = [
    {label: "Puzzle", to: "/", match: (path: string) => path === "/" || path.startsWith("/playgame") || path.startsWith("/defi")},
    {label: "Hasard", to: "/hasard", match: (path: string) => path.startsWith("/hasard")},
    {label: "Quizz", to: "/quizz", match: (path: string) => path.startsWith("/quizz")},
    {label: "Multijoueur", to: "/multijoueur", match: (path: string) => path.startsWith("/multijoueur"), admin: true},
    {label: "Social", to: "/social", match: (path: string) => path.startsWith("/social")},
];

// Défis du jour pas encore tous réussis (point orange sur l'onglet Puzzle) ; relu à chaque changement de page
function useDailyPending(enabled: boolean, pathname: string): boolean {
    const [pending, setPending] = useState(false);
    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        dailyService.overview(controller.signal)
            .then(o => setPending(o.ready && o.games.some(g => g.result === null)))
            .catch(() => undefined);
        return () => controller.abort();
    }, [enabled, pathname]);
    return enabled && pending;
}

// Roue du jour pas encore lancée aujourd'hui (point orange sur l'onglet Hasard) ; relu à chaque changement de page
// et juste après un lancer
function useWheelPending(enabled: boolean, pathname: string): boolean {
    const [pending, setPending] = useState(false);
    const [spins, setSpins] = useState(0);
    useEffect(() => {
        const onSpun = () => setSpins(n => n + 1);
        window.addEventListener(WHEEL_SPUN_EVENT, onSpun);
        return () => window.removeEventListener(WHEEL_SPUN_EVENT, onSpun);
    }, []);
    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        casinoService.wheel(controller.signal).then(w => setPending(w.available)).catch(() => undefined);
        return () => controller.abort();
    }, [enabled, pathname, spins]);
    return enabled && pending;
}

// Messages d'ami·e·s pas encore lus (point orange sur l'onglet Social) : relu à chaque changement de page,
// toutes les 30 secondes, et dès qu'une discussion est lue
function useSocialUnread(enabled: boolean, pathname: string): boolean {
    const [unread, setUnread] = useState(0);
    const [reads, setReads] = useState(0);
    useEffect(() => {
        const onRead = () => setReads(n => n + 1);
        window.addEventListener(SOCIAL_READ_EVENT, onRead);
        return () => window.removeEventListener(SOCIAL_READ_EVENT, onRead);
    }, []);
    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        const load = () => socialService.unread(controller.signal).then(setUnread).catch(() => undefined);
        void load();
        const timer = setInterval(load, 30_000);
        return () => {
            clearInterval(timer);
            controller.abort();
        };
    }, [enabled, pathname, reads]);
    return enabled && unread > 0;
}

// Récompenses du passe de saison atteintes mais pas encore récupérées (pastille sur le bouton de saison) ;
// relu à chaque changement de page, à chaque niveau de saison gagné et après chaque récompense récupérée
function useSeasonRewardsPending(enabled: boolean, pathname: string, level: number | undefined): boolean {
    const [pending, setPending] = useState(false);
    const [claims, setClaims] = useState(0);
    useEffect(() => {
        const onClaimed = () => setClaims(n => n + 1);
        window.addEventListener(SEASON_CLAIMED_EVENT, onClaimed);
        return () => window.removeEventListener(SEASON_CLAIMED_EVENT, onClaimed);
    }, []);
    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        seasonService.current(controller.signal)
            .then(p => setPending(p.season !== null && pendingLevels(p.level, p.claimed).length > 0))
            .catch(() => undefined);
        return () => controller.abort();
    }, [enabled, pathname, level, claims]);
    return enabled && pending;
}

// Calendrier de l'avent 2026 : montré du 1er au 25 décembre, puis il disparaît tout seul (la page reste ouverte) ;
// les administrateurs le voient aussi avant décembre, pour tester. Un point tant que la case du jour (ou une case
// oubliée) n'est pas ouverte ; relu à chaque changement de page et après chaque case ouverte
function useAdvent(enabled: boolean, pathname: string): { shown: boolean; pending: boolean } {
    const [state, setState] = useState({shown: false, pending: false});
    const [opened, setOpened] = useState(0);
    useEffect(() => {
        const onOpened = () => setOpened(n => n + 1);
        window.addEventListener(ADVENT_OPENED_EVENT, onOpened);
        return () => window.removeEventListener(ADVENT_OPENED_EVENT, onOpened);
    }, []);
    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        adventService.status(controller.signal)
            .then(s => setState({shown: s.promoted || (s.admin && !s.active && !s.ended), pending: adventPending(s)}))
            .catch(() => undefined);
        return () => controller.abort();
    }, [enabled, pathname, opened]);
    return enabled ? state : {shown: false, pending: false};
}

export default function Header() {
    const navigate = useNavigate();
    const {pathname} = useLocation();
    const auth = useAuth();
    const {isLoggedIn, adminMode} = auth;
    const dailyPending = useDailyPending(isLoggedIn, pathname);
    const wheelPending = useWheelPending(isLoggedIn, pathname);
    const socialUnread = useSocialUnread(isLoggedIn, pathname);
    const advent = useAdvent(isLoggedIn, pathname);
    const mobile = useMobileLayout();
    const seasonPending = useSeasonRewardsPending(isLoggedIn && currentSeason() !== undefined, pathname, auth.season?.level);
    // Hors des deux pages d'accueil (Puzzle et Hasard) : caché quand on descend, de retour dès qu'on remonte
    // la console d'administration garde le header en place (sa barre latérale et ses en-têtes se calent dessous)
    const autoHide = pathname !== "/" && pathname !== "/hasard" && !pathname.startsWith("/admin");
    const autoHidden = useHideOnScroll(autoHide, pathname);
    // Partie en cours : header caché (voir l'en-tête du fichier)
    const focusActive = useGameFocusActive();
    const gameHidden = gameExit(pathname) !== null || focusActive;
    // Place occupée en haut de l'écran par le header collé (0 quand il est caché), en variable CSS --header-space :
    // ce qui se fixe en haut de la page (ex. l'encart compact des niveaux) se cale dessous
    const headerRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const header = headerRef.current;
        if (!header) return;
        const update = () => {
            const space = autoHidden || gameHidden ? 0 : (parseFloat(getComputedStyle(header).top) || 0) + header.offsetHeight;
            document.documentElement.style.setProperty("--header-space", `${space}px`);
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(header);
        return () => observer.disconnect();
    }, [autoHidden, gameHidden, pathname]);
    // Après une victoire : valeurs d'avant jusqu'à l'arrivée des particules, puis changement animé
    // les animations suivent le vrai compte ; en mode admin, on affiche niveau 100 et crédits illimités
    const shown = useHeaderProgress(auth.account);
    const {level, xp, credits} = adminMode ? {level: 100, xp: 0, credits: auth.credits} : shown;
    // Nouveau palier de couleur atteint (niveau affiché) : popup « Nouvelle couleur »
    // pas de popup « Nouvelle couleur » en entrant dans le mode admin (niveau 100 affiché)
    const tierUp = useTierUp(auth.userId, level, isLoggedIn && auth.username !== null && !adminMode);
    // Bulle « où j'en suis » (clic sur le niveau) : position sous le header
    const [bubbleTop, setBubbleTop] = useState<number | null>(null);
    const toggleBubble = (badge: HTMLElement) => {
        if (bubbleTop !== null) return setBubbleTop(null);
        const header = badge.closest(".header")?.getBoundingClientRect();
        setBubbleTop((header?.bottom ?? 72) + 8);
    };

    const xpNextLevel = xpToNextLevel(level);
    const xpPercent = Math.min(100, (xp / xpNextLevel) * 100);

    const season = currentSeason();
    // catégories visibles (Multijoueur : administrateurs), avec leur point orange
    const tabs = TABS.filter(tab => !tab.admin || auth.isAdmin).map(tab => ({
        label: tab.label,
        to: tab.to,
        active: tab.match(pathname),
        dot: tab.to === "/" ? dailyPending && "Défis du jour à faire"
            : tab.to === "/hasard" ? wheelPending && "Roue du jour à lancer"
            : tab.to === "/social" ? socialUnread && "Messages non lus" : false,
    }));
    // Téléphone : barre du bas, sauf pendant une partie ; <html> le sait, pour garder sa place en bas de la page
    const bottomNav = mobile && !gameHidden;
    useEffect(() => {
        document.documentElement.classList.toggle("has-bottom-nav", bottomNav);
        return () => document.documentElement.classList.remove("has-bottom-nav");
    }, [bottomNav]);
    return (
        <>
        {adminMode && createPortal(<div className="admin-mode-frame" aria-hidden><span>Mode admin</span></div>, document.body)}
        <div ref={headerRef} className={`header ${isGameRoute(pathname) || isCasinoGameRoute(pathname) ? "in-game" : ""} ${autoHide ? "auto-hide" : ""} ${autoHidden ? "scrolled-away" : ""} ${gameHidden ? "game-hidden" : ""} ${mobile ? "mobile" : ""}`}
             aria-hidden={gameHidden || undefined}>
            {/* Côté gauche (logo, saison) et côté droit (zone joueur) prennent la même largeur : les onglets restent
                au centre exact du header, connecté ou non (voir .header-start et .usersection) */}
            <div className="header-start">
            <img
                src="/JokR_Logo_Full.svg"
                alt="logo"
                className="logo"
                onClick={() => navigate("/")} // Redirection vers l'accueil
            />

            {/* Passe de saison, pendant une saison : gros bouton aux couleurs de la saison, juste après le logo,
                avec le niveau de saison du joueur (connecté) */}
            {season && !mobile && (
                <Link to={SEASON_PATH} className={`header-season ${pathname.startsWith(SEASON_PATH) ? "active" : ""}`}
                      aria-label={`Saison ${season.name}${isLoggedIn ? ` : niveau ${auth.season?.level ?? 1}` : ""}, ouvrir le passe de saison${seasonPending ? " (récompenses à récupérer)" : ""}`}>
                    <FaSnowflake aria-hidden className="header-season-flake"/>
                    <span className="header-season-text" aria-hidden>
                        <b>Saison {season.name}</b>
                        {isLoggedIn && <small>Niveau {auth.season?.level ?? 1}</small>}
                    </span>
                    <span className="header-season-snow" aria-hidden><i/><i/><i/><i/><i/></span>
                    {seasonPending && <span className="header-season-dot" title="Récompenses à récupérer" aria-hidden/>}
                </Link>
            )}
            </div>

            {!mobile && (
                <nav className="header-tabs" aria-label="Catégories de jeux">
                    <div className="header-tabs-track">
                        {tabs.map(({label, to, active, dot}) => (
                            <Link key={to} to={to} className={`header-tab ${active ? "active" : ""}`}
                                  aria-current={active ? "page" : undefined}>
                                {label}
                                {dot && <span className="header-tab-dot" title={dot} aria-label={`(${dot.toLowerCase()})`}/>}
                            </Link>
                        ))}
                    </div>
                </nav>
            )}
            {bottomNav && createPortal(
                <BottomNav tabs={tabs} season={season ? {
                    name: season.name,
                    level: isLoggedIn ? auth.season?.level ?? 1 : null,
                    pending: seasonPending,
                    active: pathname.startsWith(SEASON_PATH),
                } : null}/>,
                document.body,
            )}

            {/* Au niveau de la page : jamais enfermée dans le header */}
            {tierUp.popup && createPortal(
                <TierUpPopup seed={auth.avatar ?? undefined} fallback={auth.username ?? undefined} level={tierUp.popup.level}
                             fromIndex={tierUp.popup.fromIndex} toIndex={tierUp.popup.toIndex} onClose={tierUp.close}/>,
                document.body,
            )}

            <div className="usersection">
                {isLoggedIn ? (
                    <div className="user-section">
                        {/* Niveau : étoile bleue à gauche, puis le numéro avec une petite barre d'XP dessous ;
                            un clic ouvre la bulle « où j'en suis » (couleur de contour, prochaine couleur) */}
                        <button type="button" className={`level-badge ${shown.levelPop ? "level-pop" : ""}`}
                                aria-expanded={bubbleTop !== null}
                                title={`Niveau ${level} · ${xp} / ${xpNextLevel} XP`}
                                onClick={e => toggleBubble(e.currentTarget)}>
                            <FaStar className="level-badge-star" aria-hidden/>
                            <span className="level-badge-stack">
                                <span className="level-badge-value">{level}</span>
                                <span className="level-progress" aria-hidden>
                                    <span className={`level-progress-fill ${shown.instant ? "instant" : ""}`}
                                          style={{width: `${xpPercent}%`}}/>
                                </span>
                            </span>
                        </button>
                        {bubbleTop !== null && (
                            <LevelBubble level={level} xp={xp} season={auth.season} seed={auth.avatar ?? undefined} fallback={auth.username ?? undefined}
                                         top={bubbleTop} onClose={() => setBubbleTop(null)}/>
                        )}

                        {/* Flamme : grisée tant que le joueur n'a pas joué aujourd'hui ; un clic mène à son classement */}
                        {!adminMode && auth.streak && auth.streak.days > 0 && (
                            <>
                                <span className="user-divider" aria-hidden/>
                                <Link to="/classements?onglet=flamme" className="header-streak"
                                      title={`${auth.streak.playedToday ? "Flamme du jour gardée" : "Joue aujourd'hui (grille, quizz, mise…) pour garder ta flamme"} · prochain bonus +${auth.streak.percent.toLocaleString("fr-FR")} %`}>
                                    <StreakFlame days={auth.streak.days} dim={!auth.streak.playedToday}/>
                                </Link>
                            </>
                        )}

                        <span className="user-divider" aria-hidden/>

                        {/* crédits : un clic mène à la boutique */}
                        {/* au survol : le solde exact (l'écriture est courte à partir de 10 000 : 12,3k) et le bouton
                            « Obtenir plus de crédits » (une pub contre des crédits) */}
                        <span className="credits-wrap">
                            <Link to="/boutique" className={`credits ${shown.creditsBump ? "bump" : ""}`}
                                  aria-label={`${fullCredits(credits)} crédits, ouvrir la boutique`}>
                                <FaCoins aria-hidden/>
                                <span aria-hidden>{formatCredits(credits)}</span>
                                {mobile && <FaShoppingBag className="credits-shop" aria-hidden/>}
                            </Link>
                            {/* (pas de survol au doigt : la pub est en haut de la boutique) */}
                            {!mobile && <span className="credits-tip">
                                <span aria-hidden><b>{fullCredits(credits)}</b> crédits</span>
                                <small aria-hidden>À miser au Hasard, à dépenser dans la boutique</small>
                                {!adminMode && <AdRewardButton/>}
                            </span>}
                        </span>

                        {/* calendrier de l'avent (décembre) : un point tant qu'une case attend d'être ouverte */}
                        {advent.shown && !mobile && (
                            <Link to={ADVENT_PATH} className={`header-icon header-advent ${pathname.startsWith(ADVENT_PATH) ? "active" : ""}`}
                                  title={advent.pending ? "Calendrier de l'avent · une case t'attend !" : "Calendrier de l'avent"}
                                  aria-label={advent.pending ? "Calendrier de l'avent (une case à ouvrir)" : "Calendrier de l'avent"}>
                                <FaGift aria-hidden/>
                                {advent.pending && <span className="header-icon-dot" aria-hidden/>}
                            </Link>
                        )}
                        {!mobile && (
                            <Link to="/classements" className={`header-icon ${pathname.startsWith("/classements") ? "active" : ""}`}
                                  title="Classements" aria-label="Classements">
                                <FaTrophy aria-hidden/>
                            </Link>
                        )}
                        {!mobile && (
                            <Link to="/boutique" className={`header-icon ${pathname.startsWith("/boutique") ? "active" : ""}`}
                                  title="Boutique" aria-label="Boutique">
                                <FaShoppingBag aria-hidden/>
                            </Link>
                        )}
                        {/* administrateurs : console d'administration, avec ou sans le mode admin */}
                        {auth.isAdmin && !mobile && (
                            <Link to="/admin" className={`header-icon ${pathname.startsWith("/admin") ? "active" : ""}`}
                                  title="Administration" aria-label="Administration">
                                <FaChartBar aria-hidden/>
                            </Link>
                        )}
                        <NotificationBell enabled={isLoggedIn}/>
                        <ProfileMenu level={level} xp={xp} xpNextLevel={xpNextLevel}
                                     mobileLinks={mobile ? {advent} : undefined}/>
                    </div>
                ) : mobile ? (
                    <Link to="/login" className="header-login"><FaUser aria-hidden/> Se connecter</Link>
                ) : (
                    <FaUser title="Se connecter" onClick={() => navigate("/login")}/>
                )}
            </div>
        </div>
        </>
    )
}

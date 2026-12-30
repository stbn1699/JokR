/**
 * Cloche des notifications (header, joueur connecté) :
 * - pastille rouge avec le nombre de notifications non lues
 * - un clic ouvre le panneau des dernières notifications (et les marque comme vues) ;
 *   Échap ou un clic ailleurs le ferme
 * - une notification qui arrive s'annonce par un toast sous le header (« Voir » ouvre le panneau)
 *
 * Résultats des défis : une seule notification par jour, avec la place finale sur chaque jeu joué.
 * Si elle rapporte de l'XP (50 premiers), une popup l'annonce à la place du toast (DailyRewardPopup).
 * Amis : demande reçue (Accepter / Refuser directement dans le panneau), demande acceptée.
 * Défis entre amis : grille reçue (Relever le défi), défi du jour, résultat d'un défi envoyé.
 * Loteries du Hasard : lot gagné (les crédits du header se mettent à jour à son arrivée).
 */

import "./Notifications.scss";
import {useEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {Link} from "react-router-dom";
import {FaBell, FaCheckCircle, FaFire, FaFlagCheckered, FaGift, FaMedal, FaSnowflake, FaTicketAlt, FaTimes, FaUserFriends} from "react-icons/fa";
import {type AppNotification, type ChallengeNotification, type DailyResultsNotification, type FriendNotification, isDailyResults, isFriendNotification, isLotteryWin, type LotteryWinNotification, lotteryName, isWelcome, isStreakReminder, streakReminderText, isQuizzApproved, isQuizzTheme, quizzThemeText, isQuizzReport, quizzReportText, isSeasonRewards, seasonRewardsText, isRecap, recapText} from "../../Services/notification.service.ts";
import {challengePath} from "../../Services/challenge.service.ts";
import {shareTime} from "../../Services/share.ts";
import {RECAP_PATH} from "../../Services/recap.service.ts";
import {friendsStore, useFriends} from "../../Services/friends.service.ts";
import {playerPath} from "../../Services/player.service.ts";
import Avatar from "../Avatar/Avatar.tsx";
import {formatDuration} from "../../Services/format.ts";
import {useNotifications} from "./useNotifications.ts";
import {sound} from "../../Services/sound.ts";
import DailyRewardPopup from "./DailyRewardPopup.tsx";
import WelcomePopup from "./WelcomePopup.tsx";
import {useAuth} from "../../Context/authContext.ts";
import {useWhatsNewOpen} from "../../Services/popupQueue.ts";
import {usePush} from "../../Services/push.service.ts";

// Durée d'affichage du toast
const TOAST_MS = 9000;

// Nombre à la française (4 091)
const fr = (n: number) => n.toLocaleString("fr-FR");

const ordinal = (rank: number) => <>{rank}<sup>{rank === 1 ? "er" : "e"}</sup></>;

const dayLabel = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {weekday: "long", day: "numeric", month: "long"});

// « il y a 5 min », « il y a 3 h », « il y a 2 j »
function ago(iso: string): string {
    const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (minutes < 1) return "à l'instant";
    if (minutes < 60) return `il y a ${minutes} min`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `il y a ${hours} h`;
    return `il y a ${Math.round(hours / 24)} j`;
}

// Classement du défi d'un jour, pour un jeu
const dailyBoardLink = (code: string, date: string) =>
    `/classements?onglet=defi&jeu=${code.toLowerCase()}&mois=${date.slice(0, 7)}&date=${date}`;

// Résumé en une ligne (toast) : la meilleure place
function dailySummary(n: DailyResultsNotification) {
    const best = n.data.games[0];
    if (!best) return null;
    const others = n.data.games.length - 1;
    return <>Tu termines {ordinal(best.rank)} sur {best.total} au {best.name}{others > 0 && <> (et {others} autre{others > 1 ? "s" : ""} défi{others > 1 ? "s" : ""})</>}</>;
}

export default function NotificationBell({enabled}: { enabled: boolean }) {
    const {items, rewards, welcome, unread, toast, closeToast, markAllRead, markRead} = useNotifications(enabled);
    const push = usePush(enabled);
    const [open, setOpen] = useState(false);
    // Popup des XP fermée pendant cette visite (le serveur les marque vues)
    const [rewardsClosed, setRewardsClosed] = useState(false);
    // popup de bienvenue fermée pendant cette visite (la notification est aussi marquée lue sur le serveur)
    const [welcomeClosed, setWelcomeClosed] = useState(false);
    // Profil chargé : niveau et XP actuels connus (pour rejouer l'animation du header)
    const profileLoaded = useAuth().username !== null;
    // La popup des nouveautés passe d'abord
    const whatsNewOpen = useWhatsNewOpen();
    // Notifications non lues à l'ouverture du panneau : mises en avant tant qu'il est ouvert
    const [freshIds, setFreshIds] = useState<string[]>([]);
    const rootRef = useRef<HTMLDivElement>(null);

    const openPanel = () => {
        setFreshIds(items.filter(n => n.readAt === null).map(n => n.id));
        setOpen(true);
        closeToast();
        markAllRead();
    };

    // Fermeture : clic ailleurs ou Échap
    useEffect(() => {
        if (!open) return;
        const onClick = (e: MouseEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", onClick);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onClick);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    // Loterie gagnée : la cagnotte est déjà sur le compte, le header affiche le nouveau solde
    const {refresh} = useAuth();
    const lotteryToast = toast !== null && isLotteryWin(toast);
    useEffect(() => {
        if (lotteryToast) void refresh();
    }, [lotteryToast, refresh]);

    // Le toast part tout seul
    useEffect(() => {
        if (!toast) return;
        sound.play("notify");
        const timer = window.setTimeout(closeToast, TOAST_MS);
        return () => window.clearTimeout(timer);
    }, [toast, closeToast]);

    if (!enabled) return null;

    return (
        <div className="notifications" ref={rootRef}>
            <button type="button" className={`notif-bell ${unread > 0 ? "has-unread" : ""}`}
                    aria-label={unread > 0 ? `Notifications, ${unread} non lue${unread > 1 ? "s" : ""}` : "Notifications"}
                    aria-expanded={open} onClick={() => (open ? setOpen(false) : openPanel())}>
                <FaBell aria-hidden/>
                {unread > 0 && <span className="notif-count" aria-hidden>{unread > 9 ? "9+" : unread}</span>}
            </button>

            {open && (
                <div className="notif-panel" role="dialog" aria-label="Notifications">
                    <div className="notif-panel-head">
                        <strong>Notifications</strong>
                        <button type="button" className="notif-close" aria-label="Fermer" onClick={() => setOpen(false)}>
                            <FaTimes aria-hidden/>
                        </button>
                    </div>
                    <PushSetting push={push}/>
                    {items.length === 0 ? (
                        <p className="notif-empty">Rien pour l'instant. Tes places aux défis du jour arriveront ici, chaque soir à minuit.</p>
                    ) : (
                        <ul className="notif-list">
                            {items.map(n => (
                                <li key={n.id} className={freshIds.includes(n.id) ? "fresh" : ""}>
                                    <NotificationItem notification={n} onNavigate={() => setOpen(false)}/>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            {/* Popups et toast au niveau de la page, jamais enfermés dans le header : quand il se cache en
                descendant (transform), ils se calaient sur lui au lieu de l'écran (décalés, et la page défilait) */}
            {/* nouveau compte : le cadeau de bienvenue passe avant tout le reste */}
            {welcome && !welcomeClosed && profileLoaded && !whatsNewOpen && createPortal(
                <WelcomePopup credits={welcome.data.credits} onClose={() => {
                    setWelcomeClosed(true);
                    markRead([welcome.id]);
                }}/>,
                document.body,
            )}

            {(!welcome || welcomeClosed) && rewards.length > 0 && !rewardsClosed && profileLoaded && !whatsNewOpen && createPortal(
                <DailyRewardPopup rewards={rewards} onClose={() => {
                    setRewardsClosed(true);
                    markRead(rewards.map(r => r.id));
                }}/>,
                document.body,
            )}

            {toast && !open && createPortal(
                <div className="notif-toast" role="status">
                    {isRecap(toast) ? <FaGift aria-hidden className="notif-toast-icon lottery"/>
                        : isSeasonRewards(toast) ? <FaSnowflake aria-hidden className="notif-toast-icon lottery"/>
                        : isLotteryWin(toast) ? <FaTicketAlt aria-hidden className="notif-toast-icon lottery"/>
                        : isQuizzApproved(toast) || isQuizzTheme(toast) || isQuizzReport(toast) ? <FaCheckCircle aria-hidden className="notif-toast-icon lottery"/>
                        : isStreakReminder(toast) ? <FaFire aria-hidden className="notif-toast-icon lottery"/>
                        : isDailyResults(toast) ? <FaBell aria-hidden className="notif-toast-icon"/>
                        : !isFriendNotification(toast) ? <FaFlagCheckered aria-hidden className="notif-toast-icon friend"/>
                        : <FaUserFriends aria-hidden className="notif-toast-icon friend"/>}
                    <div className="notif-toast-text">
                        {isRecap(toast) ? (
                            <>
                                <strong>{recapText(toast).title}</strong>
                                <span>{recapText(toast).body}</span>
                            </>
                        ) : isSeasonRewards(toast) ? (
                            <>
                                <strong>Saison {toast.data.name} terminée</strong>
                                <span>Tes récompenses pas récupérées : {seasonRewardsText(toast)}</span>
                            </>
                        ) : isLotteryWin(toast) ? (
                            <>
                                <strong>Tu as gagné {lotteryName(toast.data.kind)} !</strong>
                                <span>+{fr(toast.data.prize)} crédits avec {fr(toast.data.tickets)} ticket{toast.data.tickets > 1 ? "s" : ""} sur {fr(toast.data.totalTickets)}</span>
                            </>
                        ) : isQuizzReport(toast) ? (
                            <>
                                <strong>{quizzReportText(toast).title}</strong>
                                <span>{quizzReportText(toast).body}</span>
                            </>
                        ) : isQuizzTheme(toast) ? (
                            <>
                                <strong>{quizzThemeText(toast).title}</strong>
                                <span>{quizzThemeText(toast).body}</span>
                            </>
                        ) : isQuizzApproved(toast) ? (
                            <>
                                <strong>Ta question est validée !</strong>
                                <span>+{fr(toast.data.credits)} crédits · {toast.data.topicName}</span>
                            </>
                        ) : isStreakReminder(toast) ? (
                            <>
                                <strong>{streakReminderText(toast.data.days).title}</strong>
                                <span>{streakReminderText(toast.data.days).body}</span>
                            </>
                        ) : isDailyResults(toast) ? (
                            <>
                                <strong>Défis du {dayLabel(toast.data.date)} terminés</strong>
                                <span>{dailySummary(toast)}</span>
                            </>
                        ) : isWelcome(toast) ? (
                            <>
                                <strong>Bienvenue sur JokR !</strong>
                                <span>+{fr(toast.data.credits)} crédits offerts</span>
                            </>
                        ) : !isFriendNotification(toast) ? (
                            <>
                                <strong>{challengeTitle(toast)}</strong>
                                <span>{challengeText(toast)}</span>
                            </>
                        ) : toast.kind === "friend_request" ? (
                            <>
                                <strong>Demande d'ami·e</strong>
                                <span>{toast.data.username} veut être ton ami·e</span>
                            </>
                        ) : (
                            <>
                                <strong>Nouvel·le ami·e</strong>
                                <span>{toast.data.username} a accepté ta demande</span>
                            </>
                        )}
                    </div>
                    <button type="button" className="notif-toast-open" onClick={openPanel}>Voir</button>
                    <button type="button" className="notif-close" aria-label="Fermer" onClick={closeToast}>
                        <FaTimes aria-hidden/>
                    </button>
                </div>,
                document.body,
            )}
        </div>
    );
}

// Notifications sur cet appareil, même quand JokR est fermé (en haut du panneau)
function PushSetting({push}: { push: ReturnType<typeof usePush> }) {
    const {status, busy, error, enable, disable} = push;
    if (status !== "off" && status !== "on" && status !== "blocked") return null;
    return (
        <div className={`notif-push ${status}`}>
            {status === "blocked" ? (
                <p>Notifications bloquées : autorise-les dans les réglages de ton appareil.</p>
            ) : (
                <>
                    <p>{status === "on" ? "Notifications activées sur cet appareil" : "Reçois tes demandes d'ami·e, défis et lots sur cet appareil"}</p>
                    <button type="button" disabled={busy} onClick={() => void (status === "on" ? disable() : enable())}>
                        {status === "on" ? "Désactiver" : "Activer"}
                    </button>
                </>
            )}
            {error && <small role="alert">{error}</small>}
        </div>
    );
}

function NotificationItem({notification, onNavigate}: { notification: AppNotification; onNavigate: () => void }) {
    if (isLotteryWin(notification)) return <LotteryItem notification={notification} onNavigate={onNavigate}/>;
    if (isRecap(notification)) {
        const text = recapText(notification);
        return (
            <div className="notif-daily notif-lottery">
                <div className="notif-daily-head">
                    <span><FaGift aria-hidden/> {text.title}</span>
                    <small>{ago(notification.createdAt)}</small>
                </div>
                <p className="notif-lottery-detail">{text.body} <Link to={RECAP_PATH} onClick={onNavigate}>
                    {notification.kind === "recap_ready" ? "Voir mon récap" : "Revoir mon récap"}</Link></p>
            </div>
        );
    }
    if (isSeasonRewards(notification)) {
        return (
            <div className="notif-daily notif-lottery">
                <div className="notif-daily-head">
                    <span><FaSnowflake aria-hidden/> Saison {notification.data.name} terminée</span>
                    <small>{ago(notification.createdAt)}</small>
                </div>
                <p className="notif-lottery-detail">
                    {notification.data.levels} récompense{notification.data.levels > 1 ? "s" : ""} du passe pas récupérée{notification.data.levels > 1 ? "s" : ""}, données
                    d'office : {seasonRewardsText(notification)}
                </p>
            </div>
        );
    }
    if (isWelcome(notification)) {
        return (
            <div className="notif-daily notif-lottery">
                <div className="notif-daily-head">
                    <span><FaGift aria-hidden/> Bienvenue sur JokR !</span>
                    <small>{ago(notification.createdAt)}</small>
                </div>
                <p className="notif-daily-xp">+{fr(notification.data.credits)} crédits offerts</p>
            </div>
        );
    }
    if (isQuizzReport(notification)) {
        const text = quizzReportText(notification);
        return (
            <div className="notif-daily notif-lottery">
                <div className="notif-daily-head">
                    <span><FaCheckCircle aria-hidden/> {text.title}</span>
                    <small>{ago(notification.createdAt)}</small>
                </div>
                <p className="notif-lottery-detail">{text.body} <Link to={`/quizz/${notification.data.topicId}`} onClick={onNavigate}>Rejouer</Link></p>
            </div>
        );
    }
    if (isQuizzTheme(notification)) {
        const text = quizzThemeText(notification);
        return (
            <div className="notif-daily notif-lottery">
                <div className="notif-daily-head">
                    <span><FaCheckCircle aria-hidden/> {text.title}</span>
                    <small>{ago(notification.createdAt)}</small>
                </div>
                <p className="notif-lottery-detail">{text.body} <Link to={text.to} onClick={onNavigate}>
                    {notification.kind === "quizz_theme_approved" ? "Jouer" : "Reprendre"}</Link></p>
            </div>
        );
    }
    if (isQuizzApproved(notification)) {
        return (
            <div className="notif-daily notif-lottery">
                <div className="notif-daily-head">
                    <span><FaCheckCircle aria-hidden/> Ta question est validée !</span>
                    <small>{ago(notification.createdAt)}</small>
                </div>
                <p className="notif-daily-xp">+{fr(notification.data.credits)} crédits</p>
                <p className="notif-lottery-detail">
                    « {notification.data.question} » arrive dans les parties de{" "}
                    <Link to={`/quizz/${notification.data.topicId}`} onClick={onNavigate}>{notification.data.topicName}</Link>
                </p>
            </div>
        );
    }
    if (isStreakReminder(notification)) {
        const text = streakReminderText(notification.data.days);
        return (
            <div className="notif-daily notif-lottery">
                <div className="notif-daily-head">
                    <span><FaFire aria-hidden/> {text.title}</span>
                    <small>{ago(notification.createdAt)}</small>
                </div>
                <p className="notif-lottery-detail">{text.body} <Link to="/" onClick={onNavigate}>Jouer</Link></p>
            </div>
        );
    }
    if (isFriendNotification(notification)) return <FriendItem notification={notification} onNavigate={onNavigate}/>;
    if (!isDailyResults(notification)) return <ChallengeItem notification={notification} onNavigate={onNavigate}/>;
    const n = notification;
    return (
        <div className="notif-daily">
            <div className="notif-daily-head">
                <span>Défis du {dayLabel(n.data.date)}</span>
                <small>{ago(n.createdAt)}</small>
            </div>
            {(n.data.xp ?? 0) > 0 && <p className="notif-daily-xp">+{n.data.xp} XP gagnés</p>}
            <ul className="notif-daily-games">
                {n.data.games.map(g => (
                    <li key={g.code}>
                        <Link to={dailyBoardLink(g.code, n.data.date)} onClick={onNavigate}
                              title={`Classement du ${g.name} ce jour-là`}>
                            <span className={`notif-rank ${g.rank <= 3 ? `podium-${g.rank}` : ""}`}>
                                {g.rank <= 3 ? <FaMedal aria-hidden/> : null}
                                {ordinal(g.rank)}
                            </span>
                            <span className="notif-game">{g.name}</span>
                            <span className="notif-detail">sur {g.total} · {formatDuration(g.durationMs)}</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}

// Demande d'ami reçue (avec Accepter / Refuser tant qu'elle attend), ou demande acceptée
function FriendItem({notification: n, onNavigate}: { notification: FriendNotification; onNavigate: () => void }) {
    const {userId} = useAuth();
    // les listes d'amis disent si la demande attend encore une réponse
    useFriends(userId);
    const relation = friendsStore.relation(n.data.username);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const act = async (action: () => Promise<unknown>) => {
        setBusy(true);
        setError(null);
        try {
            await action();
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="notif-friend">
            <Link to={playerPath(n.data.username)} onClick={onNavigate} className="notif-friend-avatar">
                <Avatar seed={n.data.avatar} fallback={n.data.username} size={2.4} level={n.data.level}/>
            </Link>
            <div className="notif-friend-body">
                <div className="notif-daily-head">
                    <span>
                        <Link to={playerPath(n.data.username)} onClick={onNavigate}>{n.data.username}</Link>
                        {n.kind === "friend_request" ? " veut être ton ami·e" : " a accepté ta demande d'ami·e"}
                    </span>
                    <small>{ago(n.createdAt)}</small>
                </div>
                {n.kind === "friend_request" && (
                    relation === "incoming" ? (
                        <div className="notif-friend-actions">
                            <button type="button" className="accept" disabled={busy}
                                    onClick={() => void act(() => friendsStore.accept(n.data.username))}>Accepter</button>
                            <button type="button" disabled={busy}
                                    onClick={() => void act(() => friendsStore.remove(n.data.username))}>Refuser</button>
                        </div>
                    ) : (
                        <small className="notif-friend-state">{relation === "friends" ? "Vous êtes ami·e·s" : "Demande traitée"}</small>
                    )
                )}
                {error && <small className="notif-friend-error">{error}</small>}
            </div>
        </div>
    );
}

// ---------- Loteries du Hasard
function LotteryItem({notification: n, onNavigate}: { notification: LotteryWinNotification; onNavigate: () => void }) {
    return (
        <div className="notif-daily notif-lottery">
            <div className="notif-daily-head">
                <span><FaTicketAlt aria-hidden/> Tu as gagné {lotteryName(n.data.kind)} !</span>
                <small>{ago(n.createdAt)}</small>
            </div>
            <p className="notif-daily-xp">+{fr(n.data.prize)} crédits</p>
            <p className="notif-lottery-detail">
                {fr(n.data.tickets)} ticket{n.data.tickets > 1 ? "s" : ""} sur {fr(n.data.totalTickets)} ·{" "}
                <Link to="/hasard/loterie" onClick={onNavigate}>Voir les loteries</Link>
            </p>
        </div>
    );
}

// ---------- Défis entre amis
const challengeTitle = (n: ChallengeNotification) =>
    n.kind === "quizz_room" ? `${n.data.from.username} t'invite au Quizz`
    : n.kind === "quizz_duel" ? `${n.data.from.username} te défie au Quizz`
    : n.kind === "quizz_duel_result" ? `${n.data.by.username} a joué votre duel`
    : n.kind !== "challenge_result" ? `${n.data.from.username} te défie`
        : n.data.senderMs === null ? `${n.data.by.username} a joué votre duel` : `${n.data.by.username} a relevé ton défi`;

function challengeText(n: ChallengeNotification) {
    if (n.kind === "quizz_room") {
        return <>Rejoins son salon multi ({n.data.members} joueur{n.data.members > 1 ? "s" : ""}) pour jouer ensemble !</>;
    }
    if (n.kind === "quizz_duel") {
        return n.data.live ? <>Duel en direct sur {n.data.topicName} : il ou elle t'attend dans le salon !</>
            : <>Duel sur {n.data.topicName} : bats ses {n.data.score} points !</>;
    }
    if (n.kind === "quizz_duel_result") {
        const {myScore, theirScore} = n.data;
        return <>{n.data.topicName} : {myScore} – {theirScore} · {myScore > theirScore ? "tu gagnes !" : myScore < theirScore ? `${n.data.by.username} gagne` : "égalité"}</>;
    }
    if (n.kind === "friend_challenge") {
        return n.data.senderMs === null
            ? <>Un duel de {n.data.gameName} ({n.data.difficulty}) : la même grille pour vous deux. À toi !</>
            : <>Sa grille de {n.data.gameName}, faite en {shareTime(n.data.senderMs)}. À toi !</>;
    }
    if (n.kind === "daily_challenge") return <>Au {n.data.gameName} du jour : bats son temps ({shareTime(n.data.senderMs)}) !</>;
    const mine = n.data.senderMs;
    if (mine === null) return <>{n.data.gameName} en {shareTime(n.data.playerMs)} : à toi de faire mieux !</>;
    const won = n.data.playerMs < mine;
    return <>{n.data.gameName} : {shareTime(n.data.playerMs)} contre ton {shareTime(mine)} · {won ? `${n.data.by.username} te bat` : n.data.playerMs > mine ? "tu restes devant" : "égalité"}</>;
}

// Lien d'une notification de défi : la grille à faire, le défi du jour, ou la page de l'ami·e
function challengeLink(n: ChallengeNotification) {
    if (n.kind === "quizz_room") return {to: `/quizz/salon/${n.data.code}`, label: "Rejoindre le salon"};
    if (n.kind === "quizz_duel") return {to: `/quizz/duel/${n.data.duelId}`, label: n.data.live ? "Rejoindre le duel" : "Jouer le duel"};
    if (n.kind === "quizz_duel_result") return {to: `/quizz/duel/${n.data.duelId}`, label: "Voir le duel"};
    if (n.kind === "friend_challenge") return {to: challengePath(n.data.challengeId), label: "Relever le défi"};
    if (n.kind === "daily_challenge") return {to: `/defi/${n.data.gameCode}`, label: "Jouer le défi du jour"};
    if (n.data.senderMs === null) return {to: challengePath(n.data.challengeId), label: "Jouer le duel"};
    return {to: playerPath(n.data.by.username), label: "Voir son profil"};
}

function ChallengeItem({notification: n, onNavigate}: { notification: ChallengeNotification; onNavigate: () => void }) {
    const who = n.kind === "challenge_result" || n.kind === "quizz_duel_result" ? n.data.by : n.data.from;
    const link = challengeLink(n);
    return (
        <div className="notif-friend notif-challenge">
            <Link to={playerPath(who.username)} onClick={onNavigate} className="notif-friend-avatar">
                <Avatar seed={who.avatar} fallback={who.username} size={2.4} level={who.level}/>
            </Link>
            <div className="notif-friend-body">
                <div className="notif-daily-head">
                    <span><strong>{challengeTitle(n)}</strong></span>
                    <small>{ago(n.createdAt)}</small>
                </div>
                <p className="notif-challenge-text">{challengeText(n)}</p>
                <Link to={link.to} onClick={onNavigate} className="notif-challenge-link">{link.label}</Link>
            </div>
        </div>
    );
}

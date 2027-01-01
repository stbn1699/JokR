import {FaCheck, FaCoins} from "react-icons/fa";
import {type ReactNode, useEffect, useMemo, useRef, useState} from "react";
import "./SuccessPopup.scss";
import StreakFlame from "../Streak/StreakFlame.tsx";
import type {StreakWin} from "../../Models/gameResult.model.ts";
import {Link, useNavigate} from "react-router-dom";
import {playMyVictoryEffect} from "../../Services/victoryEffects.ts";
import {xpSteps} from "../../Services/leveling.ts";
import {currentSeason, seasonXpSteps} from "../../Services/seasons.ts";
import {formatDuration} from "../../Services/format.ts";
import {rewardFx} from "../../Services/rewardFx.ts";
import {sound} from "../../Services/sound.ts";
import {DAILY_HOME, dailyRankingPath} from "../../Services/dailyGames.ts";
import CountUp from "./CountUp.tsx";
import {START_DELAY_MS, withBase} from "./gaugeSteps.ts";
import XpGauge from "./XpGauge.tsx";
import ShareButton from "../PuzzleUI/ShareButton.tsx";
import {dailyShare, type Share} from "../../Services/share.ts";
import DefyFriendsButton from "../FriendChallenge/DefyFriendsButton.tsx";
import ChallengeOutcome from "../FriendChallenge/ChallengeOutcome.tsx";

// Défilement des gains (+XP, +crédits)
const COUNT_MS = 1100;
// Gains multipliés : arrivée du « ×2 » (après le défilement du gain de base) et durée de son vol
const SLAM_AT_MS = START_DELAY_MS + COUNT_MS + 350;
const SLAM_MS = 1150;

// base : gain avant multiplication · slam : le « ×2 » arrive · full : gain total
type GainPhase = "base" | "slam" | "full";

// season : XP de saison avant la victoire (pendant une saison, une deuxième jauge montre le niveau de saison)
export type Progress = { level: number; xp: number; season?: { xp: number } | null };

type SuccessPopupProps = {
    // Nom affiché du jeu ("Sudoku", "Binero")
    gameName: string;
    // Code du jeu ("SUDOKU") : lien du bouton Partager d'un défi du jour
    gameCode?: string;
    // Bouton « Défier un·e ami·e » : free = envoie la grille de cette partie, daily = défi du jour (s'il compte)
    defy?: "free" | "daily";
    // Défi d'un·e ami·e terminé : comparaison des deux temps
    challengeId?: string;
    // XP gagnée (null si le joueur n'est pas connecté)
    xpAwarded: number | null;
    // Crédits gagnés (null si le joueur n'est pas connecté)
    creditsAwarded?: number | null;
    // Gains multipliés (défi du jour : 2) ; affiché en badge s'il est supérieur à 1
    rewardMultiplier?: number;
    // Niveau et XP du joueur avant la victoire (null si pas connecté)
    before: Progress | null;
    // Temps de la partie (mesuré par le serveur)
    durationMs: number;
    // Meilleur temps du joueur sur cette configuration
    personalBest: boolean;
    // Défi du jour : place du joueur (absent hors défi)
    daily?: { counted: boolean; rank: number; total: number } | null;
    // Flamme après cette victoire (absente pour un invité ou une partie qui ne rapporte rien)
    streak?: StreakWin | null;
    onNewGame: () => void;
    // Libellé du bouton "Nouvelle partie" (ex. "Partie libre" après un défi)
    newGameLabel?: string;
    // Bouton de retour : accueil, page des défis (après un défi du jour), une autre page, ou aucun (null)
    back?: "home" | "daily" | { to: string; label: string; short: string } | null;
    // Titre et phrase sous le titre (par défaut : « <Jeu> terminé ! » et « Bravo, tu as résolu la grille. »)
    title?: string;
    subtitle?: ReactNode;
    // Encadré sous le titre (ex. tutoriel terminé)
    banner?: ReactNode;
    // Remplace l'invitation à se connecter quand il n'y a pas d'XP (ex. niveau déjà réussi)
    noXpNote?: ReactNode;
    // Bouton Partager hors défi du jour (ex. niveau réussi) : message et lien, selon le pseudo du joueur
    share?: (player: string | null) => Share;
    // Deuxième bouton d'action, après le bouton principal (ex. « Grille aléatoire »)
    extraAction?: { label: string; onClick: () => void };
};

const BACK = {
    home: {to: "/", label: "Retour à l'accueil", short: "Accueil"},
    daily: {to: DAILY_HOME, label: "Retour aux défis", short: "Défis"},
} as const;

/**
 * Popup de victoire. À afficher seulement quand la partie est gagnée (chaque affichage repart de zéro).
 *
 * Les gains (XP et crédits) défilent, puis les jauges d'XP se remplissent (voir XpGauge.tsx) : le niveau de saison
 * pendant une saison, et toujours le niveau global du compte. La même XP compte pour les deux.
 * Gains multipliés : les jauges se remplissent d'abord du gain de base ; à l'impact du « ×2 », le bonus
 * arrive en doré, puis le gain le recouvre de gauche à droite.
 * « Voir la grille » : la popup se ferme (les gains partent vers le header) et laisse la grille résolue
 * à l'écran, avec une petite barre en bas pour relancer une partie ou revenir à l'accueil.
 */
export function SuccessPopup(props: SuccessPopupProps) {
    const {gameName, gameCode, defy, challengeId, xpAwarded, creditsAwarded, rewardMultiplier = 1, before, durationMs, personalBest, daily, onNewGame, newGameLabel = "Nouvelle partie", back = "home"} = props;
    const backTo = back === null ? null : typeof back === "string" ? BACK[back] : back;
    const modalRef = useRef<HTMLDivElement | null>(null);
    // Points de départ des particules (XP en bleu, crédits en orange)
    const xpGainRef = useRef<HTMLSpanElement | null>(null);
    const creditsGainRef = useRef<HTMLSpanElement | null>(null);
    const flewRef = useRef(false);
    const navigate = useNavigate();
    // Popup fermée par « Voir la grille » : la grille résolue reste visible
    const [reviewing, setReviewing] = useState(false);

    // Grille affichée après la victoire : on la regarde, on n'y touche plus
    useEffect(() => {
        if (!reviewing) return;
        document.body.classList.add("game-review");
        return () => document.body.classList.remove("game-review");
    }, [reviewing]);

    // Étapes des jauges (une par niveau traversé), avec la limite entre gain de base et bonus
    const gauges = useMemo(() => {
        if (!before || xpAwarded === null) return null;
        const base = rewardMultiplier > 1 ? Math.round(xpAwarded / rewardMultiplier) : xpAwarded;
        const season = before.season ? currentSeason() : undefined;
        return {
            season,
            seasonSteps: season && before.season ? withBase(seasonXpSteps(before.season.xp, xpAwarded), base) : null,
            accountSteps: withBase(xpSteps(before.level, before.xp, xpAwarded), base),
        };
    }, [before, xpAwarded, rewardMultiplier]);

    useEffect(() => {
        // l'effet de victoire choisi dans la boutique (les confettis par défaut)
        void playMyVictoryEffect();
        modalRef.current?.focus();
        // Popup fermée sans passer par ses boutons (lien vers le classement...) : le header se met à jour
        return () => {
            if (!flewRef.current) rewardFx.release();
        };
    }, []);

    // Gains multipliés (défi du jour) : d'abord le gain de base, puis un gros « ×2 » s'écrase dessus
    // et les valeurs montent jusqu'au total. Sans multiplicateur (ou animations réduites) : total direct.
    const multiplied = rewardMultiplier > 1 && xpAwarded !== null;
    const [gainPhase, setGainPhase] = useState<GainPhase>(() =>
        multiplied && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "base" : "full");
    const gainLabelRef = useRef<HTMLSpanElement | null>(null);
    const slamRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (gainPhase !== "base") return;
        const timer = window.setTimeout(() => setGainPhase("slam"), SLAM_AT_MS);
        return () => window.clearTimeout(timer);
    }, [gainPhase]);

    // Le « ×2 » grossit au centre de la popup, puis plonge sur les gains
    useEffect(() => {
        if (gainPhase !== "slam") return;
        sound.play("slam");
        const slam = slamRef.current, label = gainLabelRef.current;
        if (!slam || !label) {
            const timer = window.setTimeout(() => setGainPhase("full"), 0);
            return () => window.clearTimeout(timer);
        }
        const s = slam.getBoundingClientRect(), l = label.getBoundingClientRect();
        // déplacement du centre du « ×2 » vers le centre des gains
        const dx = l.left + l.width / 2 - (s.left + s.width / 2);
        const dy = l.top + l.height / 2 - (s.top + s.height / 2);
        const anim = slam.animate([
            {transform: "translate(0, 0) scale(0) rotate(-200deg)", opacity: 0, offset: 0},
            {transform: "translate(0, 0) scale(1.25) rotate(8deg)", opacity: 1, offset: 0.3, easing: "ease-out"},
            {transform: "translate(0, 0) scale(1) rotate(-4deg)", opacity: 1, offset: 0.42},
            {transform: "translate(0, -12px) scale(1.08) rotate(-4deg)", opacity: 1, offset: 0.68, easing: "cubic-bezier(.6, 0, .9, .4)"},
            {transform: `translate(${dx}px, ${dy}px) scale(0.22) rotate(0deg)`, opacity: 1, offset: 1},
        ], {duration: SLAM_MS, fill: "forwards"});
        anim.onfinish = () => setGainPhase("full");
        return () => anim.cancel();
    }, [gainPhase]);

    const shownXp = xpAwarded !== null && gainPhase !== "full" ? Math.round(xpAwarded / rewardMultiplier) : xpAwarded;
    const shownCredits = creditsAwarded && gainPhase !== "full" ? Math.round(creditsAwarded / rewardMultiplier) : creditsAwarded;

    // Fermeture par un bouton : les gains s'envolent vers le header, puis l'action du bouton
    const closeWith = (action: () => void) => {
        flewRef.current = true;
        rewardFx.fly(xpGainRef.current, creditsGainRef.current);
        action();
    };

    if (reviewing) {
        return (
            <div className="game-review-bar" role="status">
                <span className="game-review-text">
                    <FaCheck aria-hidden/> {gameName} résolu en <strong>{formatDuration(durationMs)}</strong>
                </span>
                <span className="game-review-buttons">
                    <button type="button" className="modal-button" onClick={onNewGame}>{newGameLabel}</button>
                    {backTo && (
                        <button type="button" className="modal-button secondary" onClick={() => navigate(backTo.to)}>{backTo.short}</button>
                    )}
                </span>
            </div>
        );
    }

    return (
        <div className="modal-overlay success-overlay" role="dialog" aria-modal="true" data-open-sound="victory" aria-labelledby="success-title">
            <div ref={modalRef} className="modal success-modal win-modal" tabIndex={-1}>
                {gainPhase === "slam" && (
                    <div className="multiplier-slam-layer" aria-hidden>
                        <div ref={slamRef} className="multiplier-slam">
                            {/* rayons de lumière qui tournent derrière */}
                            <span className="multiplier-slam-rays"/>
                            <span className="multiplier-slam-text" data-text={`×${rewardMultiplier}`}>×{rewardMultiplier}</span>
                        </div>
                    </div>
                )}
                <h2 id="success-title">{props.title ?? `${gameName} terminé !`}</h2>
                <p className={`win-sub ${props.subtitle ? "" : "default"}`}>{props.subtitle ?? "Bravo, tu as résolu la grille."}</p>
                {props.banner}

                <div className="success-time">
                    <span>Temps : <strong>{formatDuration(durationMs)}</strong></span>
                    {personalBest && <span className="personal-best">Nouveau record !</span>}
                </div>

                {daily && (
                    <p className="daily-rank">
                        {daily.counted
                            ? <>Défi du jour : <strong>{daily.rank}<sup>{daily.rank === 1 ? "er" : "e"}</sup></strong> sur {daily.total}</>
                            : <>Défi déjà réussi aujourd'hui : cette partie ne compte pas.</>}
                        {" · "}<Link to={dailyRankingPath(gameCode)}>Voir le classement</Link>
                    </p>
                )}

                {props.streak && (
                    <p className="streak-win">
                        <StreakFlame days={props.streak.days}/>
                        <span>{props.streak.extended ? (props.streak.days === 1 ? "Flamme allumée !" : "Flamme ravivée !") : "Flamme déjà ravivée aujourd'hui"}</span>
                        {props.streak.percent > 0 && (
                            <small>
                                bonus +{props.streak.percent.toLocaleString("fr-FR")} %
                                {props.streak.xpBonus > 0 && <> · +{props.streak.xpBonus} XP</>}
                                {props.streak.creditsBonus > 0 && <> · +{props.streak.creditsBonus} crédit{props.streak.creditsBonus > 1 ? "s" : ""}</>}
                            </small>
                        )}
                    </p>
                )}

                {challengeId && <ChallengeOutcome challengeId={challengeId}/>}

                {/* Défi du jour classé : on peut inviter ses amis à faire mieux ; partie libre : leur envoyer la grille */}
                {gameCode && (daily?.counted || props.share || (defy === "free" && xpAwarded !== null)) && (
                    <div className="share-row">
                        {daily?.counted && <ShareButton share={player => dailyShare({gameCode, gameName, durationMs}, player)}/>}
                        {!daily?.counted && props.share && <ShareButton share={props.share}/>}
                        {defy && xpAwarded !== null && <DefyFriendsButton gameCode={gameCode} gameName={gameName} mode={defy} durationMs={durationMs}/>}
                    </div>
                )}

                {gauges && xpAwarded !== null ? (
                    <>
                        <span ref={gainLabelRef}
                              className={`win-gains ${multiplied && gainPhase === "full" ? "impact" : ""}`}>
                            <span ref={xpGainRef} className="xp-gain">
                                +<CountUp value={shownXp ?? 0} delay={START_DELAY_MS} duration={COUNT_MS}/> XP
                            </span>
                            {creditsAwarded ? (
                                <span className="credits-gain">
                                    <span ref={creditsGainRef}>
                                        <FaCoins aria-hidden/> +<CountUp value={shownCredits ?? 0}
                                                                         delay={START_DELAY_MS + 250}
                                                                         duration={COUNT_MS * 0.7}/>
                                    </span>
                                    {" "}crédit{creditsAwarded > 1 ? "s" : ""}
                                </span>
                            ) : null}
                            {rewardMultiplier > 1 && gainPhase === "full" && (
                                <span className={`reward-multiplier ${multiplied ? "landed" : ""}`}
                                      title="Défi du jour : XP et crédits doublés">×{rewardMultiplier}</span>
                            )}
                        </span>
                        <div className="xp-gauges">
                            {gauges.seasonSteps && (
                                <XpGauge season={gauges.season} steps={gauges.seasonSteps} bonusReady={gainPhase === "full"}
                                         quiet={gauges.accountSteps.some(s => s.levelUp)}/>
                            )}
                            <XpGauge steps={gauges.accountSteps} bonusReady={gainPhase === "full"}/>
                        </div>
                    </>
                ) : props.noXpNote ? (
                    <p className="xp-guest">{props.noXpNote}</p>
                ) : (
                    <p className="xp-guest">
                        <Link to="/login">Connecte-toi</Link> pour gagner de l'XP à chaque victoire.
                    </p>
                )}

                <div className="modal-buttons">
                    <button type="button" className="modal-button" onClick={() => closeWith(onNewGame)}>
                        {newGameLabel}
                    </button>
                    {props.extraAction && (
                        <button type="button" className="modal-button secondary" onClick={() => closeWith(props.extraAction!.onClick)}>
                            {props.extraAction.label}
                        </button>
                    )}
                    <button type="button" className="modal-button secondary" onClick={() => closeWith(() => setReviewing(true))}>
                        Voir la grille
                    </button>
                    {backTo && (
                        <button type="button" className="modal-button secondary" onClick={() => closeWith(() => navigate(backTo.to))}>
                            {backTo.label}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

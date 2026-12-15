/**
 * Calendrier de l'avent 2026 (/calendrieravent2026) : l'événement de décembre (voir backend/src/utils/advent.ts).
 * La page reste ouverte après l'événement : on y retrouve ses cases ouvertes.
 * - 24 cases en forme de paquets cadeaux, dans le désordre comme un vrai calendrier : une de plus chaque jour du 1er au
 *   24 décembre ; celles qu'on a oubliées s'ouvrent jusqu'au 31
 * - Une case ouverte montre ce qu'elle a donné : crédits, XP ou un objet de Noël (fonds, effet de victoire) à utiliser
 *   tout de suite ou plus tard dans Personnaliser
 * - Administrateurs : toutes les cases s'ouvrent, quel que soit le jour, et « Refermer mes cases » permet de recommencer ;
 *   en mode admin, les cases s'ouvrent à volonté sans rien donner
 * Le décor (sapins, guirlandes, cadeaux) est dans AdventScenery, la neige dans Snowfall.
 */

import {sound} from "../../Services/sound.ts";
import "../SuccessPopup/SuccessPopup.scss";
import "./AdventPage.scss";
import {type CSSProperties, type ReactNode, useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {FaCheck, FaCoins, FaGift, FaLock, FaRedo, FaStar} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import {ApiError} from "../../api/api.ts";
import {type AdventGift, type AdventOpening, adventService, type AdventStatus} from "../../Services/advent.service.ts";
import {ADVENT_DAY_COUNT, ADVENT_ITEMS, ADVENT_YEAR, isAdventItem} from "../../../backend/src/utils/advent.ts";
import {gradientCss, NOEL_ANIMATED_BACKGROUNDS, NOEL_GRADIENTS} from "../../Services/shopCatalog.ts";
import {VICTORY_EFFECTS} from "../../Services/victoryEffects.ts";
import {rewardFx} from "../../Services/rewardFx.ts";
import {equip, type Kind} from "../Shop/shopItems.tsx";
import AnimatedBackground from "../Shop/AnimatedBackground.tsx";
import {VictoryThumb} from "../Shop/VictoryArt.tsx";
import {playVictoryEffect} from "../Confetti/VictoryEffects.ts";
import AdventScenery from "./AdventScenery.tsx";
import Snowfall from "./Snowfall.tsx";
import Loader from "../Loader/Loader.tsx";

// Place des cases dans la grille (6 × 4) : dans le désordre, comme un vrai calendrier
const ORDER = [7, 14, 3, 20, 11, 1, 17, 9, 23, 5, 12, 19, 2, 15, 8, 22, 4, 18, 10, 24, 6, 13, 21, 16];

// Couleurs des paquets (papier, ruban), choisies par la place de la case
const WRAPS = [
    ["#b91c1c", "#fde68a"], ["#15803d", "#fecaca"], ["#1d4ed8", "#f8fafc"], ["#a16207", "#fef3c7"],
    ["#be185d", "#fce7f3"], ["#0f766e", "#fde68a"], ["#7c2d12", "#fdba74"], ["#4338ca", "#fde68a"],
];

const fr = (n: number) => n.toLocaleString("fr-FR");

// Un objet de Noël : son nom, sa petite image et ce qu'il personnalise
function adventItem(id: string): { name: string; thumb: ReactNode; kind: Kind; what: string } | undefined {
    if (!isAdventItem(id)) return undefined;
    const gradient = NOEL_GRADIENTS.find(g => g.id === id);
    if (gradient) return {name: gradient.name, kind: "background", what: "Fond du site", thumb: <span className="advent-thumb" style={{background: gradientCss(gradient)}}/>};
    const animated = NOEL_ANIMATED_BACKGROUNDS.find(a => a.id === id);
    if (animated) return {name: animated.name, kind: "background", what: "Fond animé", thumb: <AnimatedBackground id={animated.id} className="advent-thumb"/>};
    const effect = VICTORY_EFFECTS.find(e => e.id === id);
    if (effect && ADVENT_ITEMS[id] === "victory-effect") {
        return {name: effect.name, kind: "victory", what: "Effet de victoire", thumb: <VictoryThumb slug={effect.slug} className="advent-thumb"/>};
    }
    return undefined;
}

// Ce que contient une case, en peu de place (case ouverte)
function GiftSummary({gift}: { gift: AdventGift }) {
    const item = gift.item ? adventItem(gift.item) : undefined;
    return (
        <span className="advent-summary">
            {item && <span className="advent-summary-item" title={item.name}>{item.thumb}</span>}
            {gift.credits > 0 && <span className="advent-summary-line credits"><FaCoins aria-hidden/> {fr(gift.credits)}</span>}
            {gift.xp > 0 && <span className="advent-summary-line xp"><FaStar aria-hidden/> {fr(gift.xp)} XP</span>}
        </span>
    );
}

// Compte à rebours jusqu'à minuit (prochaine case)
function countdown(ms: number): string {
    const minutes = Math.max(0, Math.ceil(ms / 60_000));
    const h = Math.floor(minutes / 60);
    return h > 0 ? `${h} h ${String(minutes % 60).padStart(2, "0")}` : `${minutes} min`;
}

export default function AdventPage() {
    const auth = useAuth();
    const [status, setStatus] = useState<AdventStatus | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    // case en train de s'ouvrir (animation, puis la fenêtre du cadeau)
    const [opening, setOpening] = useState<number | null>(null);
    const [won, setWon] = useState<AdventOpening | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [now, setNow] = useState(() => Date.now());

    const load = (signal?: AbortSignal) => adventService.status(signal)
        .then(s => {
            setStatus(s);
            setLoadError(null);
        })
        .catch(err => {
            if (!signal?.aborted) setLoadError(err instanceof ApiError ? err.message : "Le calendrier n'a pas pu être chargé.");
        });

    useEffect(() => {
        if (!auth.isLoggedIn) return;
        const controller = new AbortController();
        void load(controller.signal);
        return () => controller.abort();
    }, [auth.isLoggedIn]);

    // compte à rebours, et nouvelle case à minuit
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, []);
    useEffect(() => {
        if (status && now >= status.nextAt) void load();
    }, [now, status]);

    const openedOf = (day: number) => status?.opened.find(o => o.day === day);
    // une case s'ouvre : elle est arrivée (ou on est administrateur), et pas encore ouverte (sauf en mode admin)
    const canOpen = (day: number) => status !== null && (day <= status.unlocked || status.admin)
        && (auth.adminMode || !openedOf(day));

    async function open(day: number) {
        if (opening !== null || !canOpen(day)) return;
        setOpening(day);
        setError(null);
        // le header garde l'ancien solde jusqu'à « Récupérer »
        if (!auth.adminMode) rewardFx.hold({level: auth.level, xp: auth.xp, credits: auth.credits});
        try {
            // le temps de l'animation de la case, en même temps que la requête
            const [result] = await Promise.all([adventService.open(day), new Promise(r => setTimeout(r, 900))]);
            if (!auth.adminMode) {
                void auth.refresh();
                setStatus(s => s && {...s, opened: [...s.opened.filter(o => o.day !== day), {day, ...result.gift}]});
            }
            sound.game("open");
            setWon(result);
        } catch (err) {
            rewardFx.release();
            sound.game("error");
            setError(err instanceof ApiError ? err.message : "La case est coincée, réessaie dans un instant.");
            void load();
        } finally {
            setOpening(null);
        }
    }

    async function reset() {
        if (!window.confirm("Refermer toutes tes cases de cette année pour les rouvrir ? Les objets gagnés restent à toi.")) return;
        try {
            await adventService.reset();
            await load();
        } catch (err) {
            setError(err instanceof ApiError ? err.message : "Les cases n'ont pas pu être refermées.");
        }
    }

    const openedCount = status?.opened.length ?? 0;
    let content: ReactNode;
    if (!auth.isLoggedIn) {
        content = (
            <div className="advent-message">
                <p>Connecte-toi pour ouvrir une case chaque jour jusqu'à Noël : crédits, XP et objets de Noël à gagner !</p>
                <Link to="/login" className="advent-button">Se connecter</Link>
            </div>
        );
    } else if (loadError) {
        content = <div className="advent-message"><p>{loadError}</p></div>;
    } else if (!status) {
        content = <Loader label="Ouverture du calendrier…"/>;
    } else {
        // case du jour (mise en avant) : le jour du mois à Paris, du 1er au 24 décembre
        const parisDay = Number(new Intl.DateTimeFormat("fr-FR", {timeZone: "Europe/Paris", day: "numeric"}).format(now));
        content = (
            <div className="advent-grid" role="list" aria-label="Cases du calendrier">
                {ORDER.map((day, place) => {
                    const gift = openedOf(day);
                    const arrived = day <= status.unlocked;
                    const today = status.active && day === parisDay;
                    const clickable = canOpen(day);
                    const [paper, ribbon] = WRAPS[place % WRAPS.length]!;
                    const state = opening === day ? "opening" : gift && !auth.adminMode ? "opened" : arrived ? "ready" : "locked";
                    return (
                        <div key={day} role="listitem" className={`advent-cell ${day === ADVENT_DAY_COUNT ? "last" : ""}`}>
                            <button type="button" className={`advent-box ${state} ${today ? "today" : ""}`}
                                    style={{"--paper": paper, "--ribbon": ribbon} as CSSProperties}
                                    disabled={!clickable || opening !== null}
                                    aria-label={gift && !auth.adminMode ? `Case ${day}, déjà ouverte`
                                        : clickable ? `Ouvrir la case ${day}` : `Case ${day}, s'ouvre le ${day} décembre`}
                                    onClick={() => void open(day)}>
                                {/* l'intérieur : ce que la case a donné */}
                                <span className="advent-inside">
                                    {gift && !auth.adminMode ? <GiftSummary gift={gift}/> : <FaGift aria-hidden className="advent-inside-icon"/>}
                                </span>
                                {/* le couvercle (le paquet fermé), qui s'ouvre comme une porte */}
                                {state !== "opened" && (
                                    <span className="advent-lid">
                                        <span className="advent-ribbon-v"/>
                                        <span className="advent-ribbon-h"/>
                                        <span className="advent-bow"/>
                                        <span className="advent-day">{day}</span>
                                        {state === "locked" && !clickable && <FaLock className="advent-lock" aria-hidden/>}
                                    </span>
                                )}
                                {state === "opened" && <span className="advent-day small">{day}</span>}
                            </button>
                        </div>
                    );
                })}
            </div>
        );
    }

    return (
        <main className="advent-page">
            <AdventScenery/>
            <Snowfall/>

            <div className="advent-content">
                <header className="advent-head">
                    <h1>Calendrier de l'avent {status?.year ?? ADVENT_YEAR}</h1>
                    <p>
                        {!status ? "Une case à ouvrir chaque jour jusqu'à Noël"
                            : status.ended ? `Le calendrier ${status.year} est terminé : voici tes cases ouvertes. Joyeux Noël !`
                            : !status.active ? "Le calendrier ouvre le 1er décembre : reviens à ce moment-là !"
                            : status.unlocked < ADVENT_DAY_COUNT ? <>Une case par jour jusqu'à Noël · prochaine case dans <b>{countdown(status.nextAt - now)}</b></>
                            : "Joyeux Noël ! Les cases oubliées s'ouvrent jusqu'au 31 décembre."}
                    </p>
                    {status && (
                        <div className="advent-progress" aria-label={`${openedCount} cases ouvertes sur ${ADVENT_DAY_COUNT}`}>
                            <span className="advent-progress-bar"><span style={{width: `${(openedCount / ADVENT_DAY_COUNT) * 100}%`}}/></span>
                            <span>{openedCount} / {ADVENT_DAY_COUNT}</span>
                        </div>
                    )}
                    {status?.admin && (
                        <div className="advent-admin">
                            <span>{auth.adminMode ? "Mode admin : toutes les cases s'ouvrent à volonté, rien n'est donné."
                                : "Administrateur : toutes les cases s'ouvrent, quel que soit le jour."}</span>
                            {!auth.adminMode && openedCount > 0 && (
                                <button type="button" className="advent-button small" onClick={() => void reset()}><FaRedo aria-hidden/> Refermer mes cases</button>
                            )}
                        </div>
                    )}
                    {error && <p className="advent-error" role="alert">{error}</p>}
                </header>

                {content}
            </div>

            {won && <GiftPopup opening={won} adminMode={auth.adminMode} onClose={() => setWon(null)}/>}
        </main>
    );
}

// Fenêtre du cadeau : ce que la case a donné ; « Récupérer » envoie les crédits et l'XP vers le header
function GiftPopup({opening, adminMode, onClose}: { opening: AdventOpening; adminMode: boolean; onClose: () => void }) {
    const auth = useAuth();
    const {gift} = opening;
    const item = gift.item ? adventItem(gift.item) : undefined;
    const xpRef = useRef<HTMLSpanElement>(null);
    const creditsRef = useRef<HTMLSpanElement>(null);
    const collectedRef = useRef(false);
    const [equipped, setEquipped] = useState(false);
    const [busy, setBusy] = useState(false);

    const collect = () => {
        if (!collectedRef.current) {
            collectedRef.current = true;
            if (!adminMode) rewardFx.fly(gift.xp > 0 ? xpRef.current : null, gift.credits > 0 ? creditsRef.current : null);
        }
        onClose();
    };

    // fermée autrement (changement de page…) : le header reprend ses vraies valeurs
    useEffect(() => () => {
        if (!collectedRef.current) rewardFx.release();
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") collect();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    async function use() {
        if (!item || !gift.item || busy) return;
        setBusy(true);
        try {
            await equip(item.kind, gift.item, auth.setBackground);
            setEquipped(true);
            if (item.kind === "victory") playVictoryEffect(gift.item);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="modal-overlay success-overlay" role="dialog" aria-modal="true" data-open-sound="off" aria-labelledby="advent-gift-title"
             onClick={e => {
                 if (e.target === e.currentTarget) collect();
             }}>
            <div className="modal success-modal advent-gift">
                <span className="advent-gift-day">{opening.day} décembre</span>
                <h2 id="advent-gift-title">{opening.day === ADVENT_DAY_COUNT ? "Joyeux Noël !" : "Surprise !"}</h2>
                {adminMode && <p className="advent-gift-note">Mode admin : rien n'est donné.</p>}

                <div className="advent-gift-list">
                    {item && (
                        <div className="advent-gift-item">
                            {item.thumb}
                            <span>
                                <small>{item.what} de Noël</small>
                                <strong>{item.name}</strong>
                            </span>
                        </div>
                    )}
                    {gift.credits > 0 && <span ref={creditsRef} className="advent-gift-line credits"><FaCoins aria-hidden/> +{fr(gift.credits)} crédits</span>}
                    {gift.xp > 0 && <span ref={xpRef} className="advent-gift-line xp"><FaStar aria-hidden/> +{fr(gift.xp)} XP</span>}
                </div>

                <div className="modal-buttons">
                    {item && !adminMode && (
                        equipped
                            ? <button type="button" className="modal-button secondary" disabled><FaCheck aria-hidden/> Utilisé</button>
                            : <button type="button" className="modal-button secondary" disabled={busy} onClick={() => void use()}>Utiliser maintenant</button>
                    )}
                    <button type="button" className="modal-button" onClick={collect}>
                        {gift.credits > 0 || gift.xp > 0 ? "Récupérer" : "Fermer"}
                    </button>
                </div>
            </div>
        </div>
    );
}

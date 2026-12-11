/**
 * Popup de la version 6 sur l'accueil : l'arrivée des saisons, en 4 pages qu'on fait défiler (flèches, points,
 * ou touches ← →) — la saison, les deux niveaux (compte et saison), le passe, et les 200 niveaux d'hiver.
 * Elle remplace la popup « Quoi de neuf ? » à la première visite en version 6 (voir GameList.tsx), une seule fois.
 * Se ferme avec « Plus tard », Échap ou un clic à côté ; « Voir la saison » ouvre la page du passe.
 */

import "../SuccessPopup/SuccessPopup.scss";
import "./SeasonLaunchPopup.scss";
import {type ReactNode, useEffect, useRef, useState} from "react";
import {useNavigate} from "react-router-dom";
import {FaArrowLeft, FaArrowRight, FaCoins, FaCrown, FaGift, FaMapMarkedAlt, FaSnowflake, FaStar, FaTicketAlt, FaUserCircle} from "react-icons/fa";
import {popupQueue} from "../../Services/popupQueue.ts";
import {APP_VERSION} from "../../Services/version.ts";
import {SEASON_PATH} from "../../Services/season.service.ts";
import {currentSeason, seasonBadge} from "../../Services/seasons.ts";
import {SEASON_FINAL_CREDITS, SEASON_ITEMS, SEASON_LEVEL_XP, SEASON_MAX_LEVEL} from "../../../backend/src/utils/seasons.ts";
import {BOSS_CHEST_CREDITS, SEASON_LEVEL_COUNT, SEASON_WORLDS, WORLD_SIZE} from "../../../backend/src/utils/seasonLevels.ts";
import Snowfall from "../Advent/Snowfall.tsx";

// « 28 février » à partir de « 2027-02-28 »
const dayMonth = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {day: "numeric", month: "long"});

// Pastille de niveau de saison, aux couleurs de la saison
function Badge({level}: { level: number }) {
    const badge = seasonBadge(level);
    if (!badge) return null;
    return <span className={`launch-badge ${badge.top ? "top" : ""}`} style={{background: badge.bg, color: badge.ink}}>{level}</span>;
}

type Page = { icon: ReactNode; title: string; body: ReactNode };

export default function SeasonLaunchPopup({onClose}: { onClose: () => void }) {
    const navigate = useNavigate();
    const modalRef = useRef<HTMLDivElement>(null);
    const [page, setPage] = useState(0);
    const season = currentSeason();
    const items = Object.keys(SEASON_ITEMS).length;

    const pages: Page[] = [
        {
            icon: <FaSnowflake/>,
            title: `La saison ${season?.name ?? "Hiver"} est lancée !`,
            body: <>
                <p>JokR vit maintenant au rythme des saisons : trois mois chacune, avec leur niveau, leur passe et leurs
                    niveaux à jouer.</p>
                <p>{season ? <>L'{season.name} dure jusqu'au <strong>{dayMonth(season.end)}</strong>.</> : null} Toute
                    l'XP que tu gagnes compte, et celle de tes grilles depuis le 1er décembre est déjà là.</p>
            </>,
        },
        {
            icon: <FaUserCircle/>,
            title: "Deux niveaux",
            body: <>
                <div className="launch-card">
                    <h3>Niveau de compte</h3>
                    <p>Il ne repart jamais à zéro et change le contour de ton icône tous les 10 niveaux. Il monte
                        maintenant plus lentement : il a été recalculé à partir de toute ton XP, il a peut-être baissé,
                        mais tu n'as rien perdu.</p>
                </div>
                <div className="launch-card">
                    <h3>Niveau de saison</h3>
                    <p>{SEASON_LEVEL_XP} XP par niveau, jusqu'au {SEASON_MAX_LEVEL}. Il s'affiche dans la pastille sous ton
                        icône, qui change de couleur tous les 10 niveaux, et repart à 1 à chaque saison.</p>
                    <div className="launch-badges" aria-hidden>
                        {[1, 10, 20, 30, 40, 50, 60, 70, 80, 90, SEASON_MAX_LEVEL].map(l => <Badge key={l} level={l}/>)}
                    </div>
                </div>
            </>,
        },
        {
            icon: <FaGift/>,
            title: "Le passe de saison",
            body: <>
                <p>Chaque niveau de saison atteint te donne une récompense, à récupérer d'un clic sur la page de la
                    saison. Elles grossissent à chaque dizaine :</p>
                <ul className="launch-list">
                    <li><FaCoins aria-hidden/> des crédits et des coffres de crédits</li>
                    <li><FaStar aria-hidden/> de l'XP pour ton compte</li>
                    <li><FaTicketAlt aria-hidden/> des tickets de la loterie de la semaine et des tours de roue en plus</li>
                    <li><FaGift aria-hidden/> {items} objets d'hiver tous les 10 niveaux, introuvables en boutique</li>
                    <li><FaCrown aria-hidden/> {SEASON_FINAL_CREDITS.toLocaleString("fr-FR")} crédits en plus au niveau {SEASON_MAX_LEVEL}</li>
                </ul>
                <p className="launch-small">Une récompense oubliée ? Elle t'est donnée le lendemain de la fin de la saison.</p>
            </>,
        },
        {
            icon: <FaMapMarkedAlt/>,
            title: `${SEASON_LEVEL_COUNT} niveaux d'hiver`,
            body: <>
                <p>{SEASON_WORLDS} mondes de {WORLD_SIZE} niveaux : dans chaque monde, un niveau de chacun des {WORLD_SIZE - 1} jeux,
                    puis un boss. Les mêmes grilles pour tout le monde, de plus en plus corsées.</p>
                <p>Le boss rapporte double XP et un coffre de {BOSS_CHEST_CREDITS} crédits, et ouvre le monde suivant. Un
                    jeu que tu ne connais pas ? Son tutoriel est à un clic, sur la carte.</p>
            </>,
        },
    ];
    const last = page === pages.length - 1;

    // Les autres popups automatiques (XP des défis) attendent sa fermeture
    useEffect(() => {
        popupQueue.setWhatsNewOpen(true);
        return () => popupQueue.setWhatsNewOpen(false);
    }, []);

    useEffect(() => {
        modalRef.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
            if (e.key === "ArrowRight") setPage(p => Math.min(p + 1, pages.length - 1));
            if (e.key === "ArrowLeft") setPage(p => Math.max(p - 1, 0));
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose, pages.length]);

    return (
        <div className="modal-overlay success-overlay" role="dialog" aria-modal="true" aria-labelledby="season-launch-title"
             onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="modal success-modal season-launch" ref={modalRef} tabIndex={-1}>
                <Snowfall className="launch-snow"/>
                <div className="launch-content">
                    <p className="launch-tag">Nouveau · Version {APP_VERSION.split(".")[0]}</p>

                    {/* toutes les pages dans la même case : la popup prend la hauteur de la plus grande, les boutons ne
                        bougent pas ; seule la page en cours est visible, et elle arrive en glissant */}
                    <div className="launch-pages">
                        {pages.map((p, i) => (
                            <div key={i} className={`launch-page ${i === page ? "active" : ""}`} aria-hidden={i !== page}>
                                <span className="launch-icon" aria-hidden>{p.icon}</span>
                                <h2 id={i === page ? "season-launch-title" : undefined}>{p.title}</h2>
                                {p.body}
                            </div>
                        ))}
                    </div>

                    <div className="launch-nav">
                        <button type="button" className="launch-arrow" onClick={() => setPage(p => p - 1)} disabled={page === 0}
                                aria-label="Page précédente"><FaArrowLeft/></button>
                        <div className="launch-dots">
                            {pages.map((p, i) => (
                                <button key={i} type="button" className={i === page ? "active" : ""} onClick={() => setPage(i)}
                                        aria-label={`Page ${i + 1} : ${p.title}`} aria-current={i === page}/>
                            ))}
                        </div>
                        <button type="button" className="launch-arrow" onClick={() => setPage(p => p + 1)} disabled={last}
                                aria-label="Page suivante"><FaArrowRight/></button>
                    </div>

                    <div className="modal-buttons">
                        {last
                            ? <button type="button" className="modal-button" onClick={() => {
                                onClose();
                                navigate(SEASON_PATH);
                            }}><FaSnowflake aria-hidden/> Voir la saison</button>
                            : <button type="button" className="modal-button" onClick={() => setPage(p => p + 1)}>Suivant</button>}
                        <button type="button" className="modal-button secondary" onClick={onClose}>Plus tard</button>
                    </div>
                </div>
            </div>
        </div>
    );
}

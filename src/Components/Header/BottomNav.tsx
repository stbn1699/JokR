/**
 * Barre des catégories en bas de l'écran, sur téléphone (voir useMobileLayout) : remplace les onglets du header,
 * comme dans une appli. Puzzle, Hasard, la saison au centre (gros flocon, niveau de saison et pastille des
 * récompenses à récupérer), Quizz, Multijoueur et Social.
 * Les points orange sont ceux des onglets du header (défis du jour, roue du jour, messages non lus).
 * Elle est rendue par le Header (qui connaît déjà ces points), au niveau de la page, et cachée pendant une partie.
 */

import "./BottomNav.scss";
import type {ComponentType} from "react";
import {Link} from "react-router-dom";
import {FaComments, FaDice, FaPuzzlePiece, FaQuestion, FaSnowflake, FaUsers} from "react-icons/fa";
import {SEASON_PATH} from "../../Services/season.service.ts";

export type BottomNavTab = {
    label: string;
    to: string;
    active: boolean;
    // point orange (texte lu par les lecteurs d'écran), false sinon
    dot: string | false;
};

const ICONS: Record<string, ComponentType<{ "aria-hidden"?: boolean }>> = {
    "/": FaPuzzlePiece,
    "/hasard": FaDice,
    "/quizz": FaQuestion,
    "/multijoueur": FaUsers,
    "/social": FaComments,
};

// noms trop longs pour la barre (320 px)
const SHORT_LABELS: Record<string, string> = {"/multijoueur": "Multi"};

type BottomNavProps = {
    tabs: BottomNavTab[];
    // pendant une saison : son nom, le niveau du joueur (null : invité), et s'il a des récompenses à récupérer
    season: { name: string; level: number | null; pending: boolean; active: boolean } | null;
};

export default function BottomNav({tabs, season}: BottomNavProps) {
    // la saison se place au milieu des catégories
    const middle = Math.ceil(tabs.length / 2);
    const item = (tab: BottomNavTab) => {
        const Icon = ICONS[tab.to] ?? FaPuzzlePiece;
        return (
            <Link key={tab.to} to={tab.to} aria-label={SHORT_LABELS[tab.to] && tab.label} className={`bottom-nav-item ${tab.active ? "active" : ""}`}
                  aria-current={tab.active ? "page" : undefined}>
                <span className="bottom-nav-icon">
                    <Icon aria-hidden/>
                    {tab.dot && <span className="bottom-nav-dot" aria-label={`(${tab.dot.toLowerCase()})`}/>}
                </span>
                <span className="bottom-nav-label">{SHORT_LABELS[tab.to] ?? tab.label}</span>
            </Link>
        );
    };

    return (
        <nav className="bottom-nav" aria-label="Catégories de jeux">
            {tabs.slice(0, middle).map(item)}
            {season && (
                <Link to={SEASON_PATH} className={`bottom-nav-season ${season.active ? "active" : ""}`}
                      aria-current={season.active ? "page" : undefined}
                      aria-label={`Saison ${season.name}${season.level !== null ? ` : niveau ${season.level}` : ""}, ouvrir le passe de saison${season.pending ? " (récompenses à récupérer)" : ""}`}>
                    <span className="bottom-nav-season-disc" aria-hidden>
                        <FaSnowflake/>
                        {season.level !== null && <b>{season.level}</b>}
                        {season.pending && <span className="bottom-nav-dot"/>}
                    </span>
                    <span className="bottom-nav-label" aria-hidden>Saison</span>
                </Link>
            )}
            {tabs.slice(middle).map(item)}
        </nav>
    );
}

import "./Recap.scss";
import {Link} from "react-router-dom";
import {RECAP_PATH, recapOnHome, useRecapStatus} from "../../Services/recap.service.ts";
import {jokerImage} from "./recapJokers.ts";

/**
 * Carte « Ton récap 2026 », en tout premier sur les pages de jeux (Puzzles, Hasard, Quizz, Multijoueur) jusqu'au
 * 10 janvier, pour l'ouvrir et le rouvrir autant qu'on veut. Rien pour qui n'a pas joué dans l'année.
 * - tile : dans la grille des puzzles, comme une carte de jeu ; sinon une bande sur toute la largeur
 */
export default function RecapEntry({tile = false}: { tile?: boolean }) {
    const status = useRecapStatus();
    if (!recapOnHome(status)) return null;
    const art = <img src={jokerImage("curieux")} alt="" draggable={false}/>;
    const text = status.preview ? "Aperçu administrateur" : status.gift.claimed ? "Revoir tes cartes" : "Un cadeau t'attend au bout";
    if (!tile) {
        return (
            <Link to={RECAP_PATH} className="recap-banner">
                {art}
                <span><strong>Ton récap {status.year}</strong>{text}</span>
            </Link>
        );
    }
    return (
        <div className="game-card appear recap-tile">
            <div className="game-tile">
                <Link to={RECAP_PATH} className="game">
                    {art}
                    <h1>Ton récap {status.year}</h1>
                    <span className="recap-tile-sub">{text}</span>
                </Link>
            </div>
            <p className="recap-tile-line" aria-hidden>{status.preview ? "Aperçu admin" : status.gift.claimed ? "À revoir" : "Un cadeau au bout"}</p>
        </div>
    );
}

import "./GameExitBar.scss";
import {Link, useLocation} from "react-router-dom";
import {FaChevronLeft} from "react-icons/fa";
import {gameExit} from "../../Services/routes.ts";

/**
 * Pendant une partie, le header du site est caché (voir gameExit) : cette barre discrète, en haut à gauche, le
 * remplace pour quitter la partie (retour à l'accueil, aux défis du jour ou à la carte des niveaux).
 */
export default function GameExitBar() {
    const exit = gameExit(useLocation().pathname);
    if (!exit) return null;
    return (
        <nav className="game-exit" aria-label="Quitter la partie">
            <Link to={exit.to} className="game-exit-link" title={`Quitter la partie · ${exit.label}`}>
                <FaChevronLeft aria-hidden/> {exit.label}
            </Link>
        </nav>
    );
}

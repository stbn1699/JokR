import {type MouseEvent, type ReactNode, useState} from "react";
import {FaExclamationTriangle, FaQuestion, FaRedo, FaUndo} from "react-icons/fa";
import GameTimer from "./GameTimer.tsx";
import ResetButton from "./ResetButton.tsx";
import type {Clock} from "./useGameFlow.ts";
import "../SuccessPopup/SuccessPopup.scss";

type GameToolbarProps = {
    gameName: string;
    // Sous-titre : "Défi du jour · ×2" ou "Défi du 31 octobre"
    label?: ReactNode;
    clock: Clock;
    canUndo: boolean;
    canRedo: boolean;
    onUndo: () => void;
    onRedo: () => void;
    // « Vider la grille » : efface toutes les saisies du joueur (absent : pas de bouton)
    onReset?: () => void;
    canReset?: boolean;
    // « Montrer les coups interdits » (absent : pas de bouton, ex. Tracé, où un coup interdit ne peut pas être joué)
    showErrors?: boolean;
    onToggleErrors?: (value: boolean) => void;
    errorCount?: number;
    // Règles du jeu, affichées dans une popup (bouton « ? »)
    rules?: ReactNode;
    // Option propre au jeu (ex. croix automatiques du Queens), bouton à bascule avant les règles
    extraToggle?: { active: boolean; onToggle: () => void; label: string; icon: ReactNode };
};

// Les boutons ne prennent pas le focus : la case sélectionnée dans la grille le garde
const keepGridFocus = (e: MouseEvent<HTMLButtonElement>) => e.preventDefault();

/**
 * Barre d'outils des jeux sur téléphone (cachée sur grand écran, où le panneau Actions fait le même travail) :
 * nom du jeu, chrono, annuler / rétablir, vider la grille, montrer les coups interdits et règles.
 * Tout tient sur une ligne au-dessus de la grille, pour jouer sans faire défiler la page.
 */
export default function GameToolbar(props: GameToolbarProps) {
    const [rulesOpen, setRulesOpen] = useState(false);

    return (
        <div className="game-toolbar">
            <div className="game-toolbar-title">
                <strong>{props.gameName}</strong>
                {props.label && <span className="game-toolbar-label">{props.label}</span>}
            </div>

            <GameTimer clock={props.clock}/>

            <div className="game-toolbar-buttons">
                <button type="button" data-sound="off" disabled={!props.canUndo} onMouseDown={keepGridFocus} onClick={props.onUndo}
                        aria-label="Annuler">
                    <FaUndo aria-hidden/>
                </button>
                <button type="button" data-sound="off" disabled={!props.canRedo} onMouseDown={keepGridFocus} onClick={props.onRedo}
                        aria-label="Rétablir">
                    <FaRedo aria-hidden/>
                </button>
                {props.onReset && <ResetButton compact enabled={props.canReset ?? false} onReset={props.onReset}/>}
                {props.onToggleErrors && (
                    <button type="button" className={`errors ${props.showErrors ? "active" : ""}`} aria-pressed={props.showErrors}
                            onMouseDown={keepGridFocus} onClick={() => props.onToggleErrors?.(!props.showErrors)}
                            aria-label="Montrer les coups interdits"
                            title="Montrer les coups interdits (règles enfreintes, pas les cases mal placées)">
                        <FaExclamationTriangle aria-hidden/>
                        {props.showErrors && (props.errorCount ?? 0) > 0 && <span className="game-toolbar-count">{props.errorCount}</span>}
                    </button>
                )}
                {props.extraToggle && (
                    <button type="button" className={`extra ${props.extraToggle.active ? "active" : ""}`}
                            aria-pressed={props.extraToggle.active} aria-label={props.extraToggle.label}
                            title={props.extraToggle.label}
                            onMouseDown={keepGridFocus} onClick={props.extraToggle.onToggle}>
                        {props.extraToggle.icon}
                    </button>
                )}
                {props.rules && (
                    <button type="button" onMouseDown={keepGridFocus} onClick={() => setRulesOpen(true)} aria-label="Règles">
                        <FaQuestion aria-hidden/>
                    </button>
                )}
            </div>

            {rulesOpen && (
                <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Règles"
                     onClick={() => setRulesOpen(false)}>
                    <div className="modal game-rules-modal" onClick={e => e.stopPropagation()}>
                        <h2>Règles</h2>
                        {props.rules}
                        <div className="modal-buttons">
                            <button type="button" className="modal-button" onClick={() => setRulesOpen(false)}>Compris</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

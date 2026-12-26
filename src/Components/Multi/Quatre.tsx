import type {CSSProperties} from "react";
import {FaEject} from "react-icons/fa";
import {quatreCanEject, type QuatreState} from "../../../backend/src/utils/quatreEnLigne.ts";

/**
 * Plateau du quatre en ligne : 7 colonnes de 6 trous (ou plus, réglage). Un clic sur une colonne y lâche un jeton
 * (jaune : place 0, rouge : place 1) ; au survol, le jeton attend au-dessus de la colonne. Le dernier jeton tombe en
 * glissant, l'alignement gagnant ressort sur le plateau final.
 * - Éjection : sous chaque colonne dont le jeton du bas est à moi, un bouton le retire.
 * - Récolte : les points de chacun au-dessus, les jetons alignés cerclés.
 * Sans `onPlay` : en lecture (tour de l'adversaire, spectateur, plateau final).
 */
export default function QuatreBoard({state, onPlay, small = false}: { state: QuatreState; onPlay?: (move: number) => void; small?: boolean }) {
    const {cols, rows} = state;
    const full = (col: number) => state.cells[col] !== null;
    const lastRow = state.last === null ? 0 : Math.floor(state.last / cols);
    const columns = Array.from({length: cols}, (_, col) => col);
    const sized = {"--cols": cols} as CSSProperties;
    return (
        <>
            {state.variant === "recolte" && (
                <p className="duel-count"><span className="yellow">● {state.points[0]}</span> alignements <span className="red">{state.points[1]} ●</span></p>
            )}
            <div className={`quatre-board ${small ? "small" : ""} ${state.line ? "over" : ""}`} style={sized} role="grid" aria-label="Plateau du quatre en ligne">
                {columns.map(col => {
                    const canPlay = !!onPlay && !full(col);
                    return (
                        <button key={col} type="button" className={`quatre-col ${canPlay ? "playable" : ""}`} disabled={!canPlay}
                                aria-label={`Colonne ${col + 1}`} onClick={() => onPlay?.(col)}>
                            {canPlay && <span className={`quatre-ghost seat-${state.turn}`} aria-hidden/>}
                            {Array.from({length: rows}, (_, row) => {
                                const i = row * cols + col;
                                const cell = state.cells[i];
                                return (
                                    <span key={row} className={`quatre-hole ${state.line?.includes(i) || state.harvest.includes(i) ? "line" : ""}`}>
                                        {cell !== null && (
                                            <span className={`quatre-disc seat-${cell} ${state.last === i ? "last" : ""}`}
                                                  style={state.last === i ? {"--drop": lastRow + 1} as CSSProperties : undefined}/>
                                        )}
                                    </span>
                                );
                            })}
                        </button>
                    );
                })}
            </div>
            {state.variant === "ejection" && !small && (
                <div className="quatre-ejects" style={sized} role="group" aria-label="Retirer un de tes jetons du bas">
                    {columns.map(col => (
                        <button key={col} type="button" disabled={!onPlay || !quatreCanEject(state, state.turn, col)}
                                title="Retirer ton jeton du bas" aria-label={`Retirer le jeton du bas de la colonne ${col + 1}`}
                                onClick={() => onPlay?.(cols + col)}><FaEject aria-hidden/></button>
                    ))}
                </div>
            )}
        </>
    );
}

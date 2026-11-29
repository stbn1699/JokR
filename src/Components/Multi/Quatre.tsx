import type {CSSProperties} from "react";
import {QUATRE_COLS, QUATRE_ROWS, type QuatreState} from "../../../backend/src/utils/quatreEnLigne.ts";

/**
 * Plateau du quatre en ligne : 7 colonnes de 6 trous. Un clic sur une colonne y lâche un jeton (jaune : place 0,
 * rouge : place 1) ; au survol, le jeton attend au-dessus de la colonne. Le dernier jeton tombe en glissant,
 * l'alignement gagnant ressort sur le plateau final.
 * Sans `onPlay` : en lecture (tour de l'adversaire, spectateur, plateau final).
 */
export default function QuatreBoard({state, onPlay, small = false}: { state: QuatreState; onPlay?: (col: number) => void; small?: boolean }) {
    const full = (col: number) => state.cells[col] !== null;
    const lastRow = state.last === null ? 0 : Math.floor(state.last / QUATRE_COLS);
    return (
        <div className={`quatre-board ${small ? "small" : ""} ${state.line ? "over" : ""}`} role="grid" aria-label="Plateau du quatre en ligne">
            {Array.from({length: QUATRE_COLS}, (_, col) => {
                const canPlay = !!onPlay && !full(col);
                return (
                    <button key={col} type="button" className={`quatre-col ${canPlay ? "playable" : ""}`} disabled={!canPlay}
                            aria-label={`Colonne ${col + 1}`} onClick={() => onPlay?.(col)}>
                        {canPlay && <span className={`quatre-ghost seat-${state.turn}`} aria-hidden/>}
                        {Array.from({length: QUATRE_ROWS}, (_, row) => {
                            const i = row * QUATRE_COLS + col;
                            const cell = state.cells[i];
                            return (
                                <span key={row} className={`quatre-hole ${state.line?.includes(i) ? "line" : ""}`}>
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
    );
}

import type {CSSProperties} from "react";
import {morpionFading, type MorpionState} from "../../../backend/src/utils/morpion.ts";

/**
 * Plateau du morpion dans un salon : 3 × 3 cases (ou plus, réglage), éphémère : le signe qui va s'effacer est pâli ; croix (place 0) en bleu, ronds (place 1) en rose.
 * Le tour de jeu (à qui de jouer, envoi du coup) est géré par DuelPlay ; le plateau final, avec la ligne gagnante
 * allumée, est montré sur l'écran de résultat (Results).
 */

export function Mark({seat}: { seat: 0 | 1 }) {
    return seat === 0 ? (
        <svg viewBox="0 0 100 100" className="morpion-mark x" aria-label="croix">
            <path d="M22 22 L78 78 M78 22 L22 78"/>
        </svg>
    ) : (
        <svg viewBox="0 0 100 100" className="morpion-mark o" aria-label="rond">
            <circle cx="50" cy="50" r="29"/>
        </svg>
    );
}

// Plateau seul ; sans `onPlay`, en lecture (plateau final sur l'écran de résultat)
export function MorpionBoard({state, onPlay, small = false}: { state: MorpionState; onPlay?: (cell: number) => void; small?: boolean }) {
    const fading = morpionFading(state);
    return (
        <div className={`morpion-board ${small ? "small" : ""} ${state.size > 5 ? "dense" : ""}`} style={{"--size": state.size} as CSSProperties} role="grid" aria-label="Plateau du morpion">
            {state.board.map((cell, i) => {
                const playable = !!onPlay && cell === null;
                return (
                    <button key={i} type="button" role="gridcell"
                            className={`morpion-cell ${state.line?.includes(i) ? "line" : ""} ${playable ? "playable" : ""} ${fading === i ? "fading" : ""}`}
                            disabled={!playable} aria-label={`Case ${i + 1}${cell === null ? "" : cell === 0 ? ", croix" : ", rond"}${fading === i ? ", va s'effacer" : ""}`}
                            onClick={() => onPlay?.(i)}>
                        {cell !== null && <Mark seat={cell}/>}
                        {playable && <span className="morpion-ghost"><Mark seat={state.turn}/></span>}
                    </button>
                );
            })}
        </div>
    );
}

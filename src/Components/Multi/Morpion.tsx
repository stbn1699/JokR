import {useState} from "react";
import type {MorpionState} from "../../../backend/src/utils/morpion.ts";
import {multiService, type RoomView} from "../../Services/multi.service.ts";

/**
 * Plateau du morpion dans un salon : 3 × 3 cases, croix (place 0) en bleu, ronds (place 1) en rose.
 * Le coup part au serveur ; le plateau se met à jour avec la nouvelle version du salon (useRoom).
 * Le coup gagnant (ou la dernière case) termine la partie : le salon passe à l'écran de résultat (Results), qui
 * montre le plateau final avec la ligne gagnante allumée.
 */

function Mark({seat}: { seat: 0 | 1 }) {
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
    return (
        <div className={`morpion-board ${small ? "small" : ""}`} role="grid" aria-label="Plateau du morpion">
            {state.board.map((cell, i) => {
                const playable = !!onPlay && cell === null;
                return (
                    <button key={i} type="button" role="gridcell"
                            className={`morpion-cell ${state.line?.includes(i) ? "line" : ""} ${playable ? "playable" : ""}`}
                            disabled={!playable} aria-label={`Case ${i + 1}${cell === null ? "" : cell === 0 ? ", croix" : ", rond"}`}
                            onClick={() => onPlay?.(i)}>
                        {cell !== null && <Mark seat={cell}/>}
                        {playable && <span className="morpion-ghost"><Mark seat={state.turn}/></span>}
                    </button>
                );
            })}
        </div>
    );
}

export default function Morpion({room}: { room: RoomView<MorpionState> }) {
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const state = room.state;
    const mySeat = room.seats.indexOf(room.you ?? "");
    const name = (seat: number) => room.members.find(m => m.id === room.seats[seat])?.name ?? "?";

    if (!state) return null;

    const play = (cell: number) => {
        setSending(true);
        setError(null);
        multiService.play(room.code, cell)
            .catch(err => setError(err instanceof Error ? err.message : "Une erreur est survenue."))
            .finally(() => setSending(false));
    };

    const myTurn = mySeat === state.turn;
    return (
        <section className="morpion">
            {mySeat < 0 && <p className="morpion-watching">Tu regardes la partie</p>}
            <p className={`morpion-status ${myTurn ? "mine" : ""}`} aria-live="polite">
                {myTurn ? "À toi de jouer" : `Au tour de ${name(state.turn)}`}
            </p>
            <MorpionBoard state={state} onPlay={myTurn && !sending ? play : undefined}/>
            {error && <p className="multi-error" role="alert">{error}</p>}
        </section>
    );
}

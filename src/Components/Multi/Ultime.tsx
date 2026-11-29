import {ultimePlayable, type UltimeState} from "../../../backend/src/utils/morpionUltime.ts";
import {Mark} from "./Morpion.tsx";

/**
 * Plateau du morpion ultime : 9 petites grilles en grand morpion.
 * Les petites grilles où l'on peut jouer s'allument (seulement pour le joueur dont c'est le tour) ; une grille gagnée
 * est recouverte par le grand signe de son gagnant ; le dernier coup est entouré.
 * Sans `onPlay` : en lecture (tour de l'adversaire, spectateur, plateau final).
 */
export default function UltimeBoard({state, onPlay, small = false}: { state: UltimeState; onPlay?: (cell: number) => void; small?: boolean }) {
    const playable = onPlay ? ultimePlayable(state) : [];
    return (
        <div className={`ultime-board ${small ? "small" : ""}`} role="grid" aria-label="Plateau du morpion ultime">
            {state.boards.map((owner, g) => (
                <div key={g} className={`ultime-small ${playable.includes(g) ? "playable" : ""} ${state.line?.includes(g) ? "line" : ""} ${owner === "draw" ? "full" : ""}`}>
                    {state.cells.slice(g * 9, g * 9 + 9).map((cell, c) => {
                        const i = g * 9 + c;
                        const canPlay = playable.includes(g) && cell === null;
                        return (
                            <button key={c} type="button" role="gridcell" disabled={!canPlay}
                                    className={`ultime-cell ${state.last === i ? "last" : ""} ${canPlay ? "playable" : ""}`}
                                    aria-label={`Grille ${g + 1}, case ${c + 1}${cell === null ? "" : cell === 0 ? ", croix" : ", rond"}`}
                                    onClick={() => onPlay?.(i)}>
                                {cell !== null && <Mark seat={cell}/>}
                            </button>
                        );
                    })}
                    {(owner === 0 || owner === 1) && <span className="ultime-owner"><Mark seat={owner}/></span>}
                </div>
            ))}
        </div>
    );
}

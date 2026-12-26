import {useEffect, useState, useSyncExternalStore} from "react";
import {ultimePlayable, type UltimeState} from "../../../backend/src/utils/morpionUltime.ts";
import {Mark} from "./Morpion.tsx";

/**
 * Plateau du morpion ultime : 9 petites grilles en grand morpion.
 * Les petites grilles où l'on peut jouer s'allument (seulement pour le joueur dont c'est le tour) ; une grille gagnée
 * est recouverte par le grand signe de son gagnant ; le dernier coup est entouré.
 * Sans `onPlay` : en lecture (tour de l'adversaire, spectateur, plateau final).
 *
 * Sur un téléphone (ZOOM_QUERY), les 81 cases entières seraient trop petites pour le doigt : une seule petite grille
 * est montrée en grand (ZoomedBoard), avec la carte des 9 grilles en dessous pour en regarder une autre.
 * La grille montrée suit la partie : celle du coup qui vient d'être joué, puis, à son tour, celle où l'on doit jouer.
 */

const ZOOM_QUERY = "(max-width: 640px)";
const subscribeZoom = (onChange: () => void) => {
    const query = window.matchMedia(ZOOM_QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
};
const useZoomed = () => useSyncExternalStore(subscribeZoom, () => window.matchMedia(ZOOM_QUERY).matches, () => false);

// nom d'une petite grille, d'après sa place dans le grand morpion
const GRID_NAMES = ["en haut à gauche", "en haut", "en haut à droite", "à gauche", "au centre", "à droite", "en bas à gauche", "en bas", "en bas à droite"];

type Props = { state: UltimeState; onPlay?: (cell: number) => void; small?: boolean };

export default function UltimeBoard({state, onPlay, small = false}: Props) {
    const zoomed = useZoomed();
    const board = zoomed && !small ? <ZoomedBoard state={state} onPlay={onPlay}/> : <FullBoard state={state} onPlay={onPlay} small={small}/>;
    if (!state.byGrids) return board;
    // conquête, ou départage aux grilles : le compte des petites grilles
    const count = (mark: 0 | 1) => state.boards.filter(b => b === mark).length;
    return (
        <>
            <p className="duel-count"><span className="x">✕ {count(0)}</span> petites grilles <span className="o">{count(1)} ◯</span></p>
            {board}
        </>
    );
}

function FullBoard({state, onPlay, small = false}: Props) {
    const playable = onPlay ? ultimePlayable(state) : [];
    return (
        <div className={`ultime-board ${small ? "small" : ""}`} role="grid" aria-label="Plateau du morpion ultime">
            {state.boards.map((_, g) => <SmallGrid key={g} state={state} g={g} playable={playable} onPlay={onPlay}/>)}
        </div>
    );
}

// une petite grille : ses 9 cases, et le grand signe de son gagnant par-dessus
function SmallGrid({state, g, playable, onPlay, className = ""}: {
    state: UltimeState; g: number; playable: number[]; onPlay?: (cell: number) => void; className?: string;
}) {
    const owner = state.boards[g];
    return (
        <div className={`ultime-small ${className} ${playable.includes(g) ? "playable" : ""} ${state.line?.includes(g) ? "line" : ""} ${owner === "draw" ? "full" : ""}`}>
            {state.cells.slice(g * 9, g * 9 + 9).map((cell, c) => {
                const i = g * 9 + c;
                const canPlay = playable.includes(g) && cell === null;
                return (
                    <button key={c} type="button" role="gridcell" disabled={!canPlay}
                            className={`ultime-cell ${state.last === i ? "last" : ""} ${canPlay ? "playable" : ""}`}
                            aria-label={`Grille ${g + 1}, case ${c + 1}${cell === null ? "" : cell === 0 ? ", croix" : ", rond"}`}
                            onClick={() => onPlay?.(i)}>
                        {cell !== null && <Mark seat={cell}/>}
                        {canPlay && className && <span className="morpion-ghost"><Mark seat={state.turn}/></span>}
                    </button>
                );
            })}
            {(owner === 0 || owner === 1) && <span className="ultime-owner"><Mark seat={owner}/></span>}
        </div>
    );
}

// Téléphone : la grille regardée en grand, la carte des 9 grilles pour changer
function ZoomedBoard({state, onPlay}: { state: UltimeState; onPlay?: (cell: number) => void }) {
    const playable = onPlay ? ultimePlayable(state) : [];
    const [focus, setFocus] = useState(() => state.forced ?? (state.last !== null ? Math.floor(state.last / 9) : 4));

    // un coup vient d'être joué : on montre la grille où il l'a été, puis, à mon tour, celle où je dois jouer
    const myTurn = !!onPlay;
    const forced = playable.length === 1 ? playable[0]! : null;
    const [seen, setSeen] = useState({last: state.last, myTurn, forced});
    if (seen.last !== state.last || seen.myTurn !== myTurn || seen.forced !== forced) {
        setSeen({last: state.last, myTurn, forced});
        if (seen.last !== state.last && state.last !== null) setFocus(Math.floor(state.last / 9));
        else if (myTurn && forced !== null) setFocus(forced);
    }
    useEffect(() => {
        if (!myTurn || forced === null) return;
        const t = window.setTimeout(() => setFocus(forced), 900);
        return () => window.clearTimeout(t);
    }, [state.last, myTurn, forced]);

    const owner = state.boards[focus];
    const status = owner === 0 || owner === 1 ? "Grille gagnée" : owner === "draw" ? "Grille pleine, sans gagnant"
        : playable.includes(focus) ? "Tu joues ici"
            : myTurn ? (playable.length > 1 ? "Choisis une grille allumée" : "Tu ne peux pas jouer ici")
                : state.forced === focus && !state.winner && !state.draw ? "L'adversaire doit jouer ici" : "";

    return (
        <div className="ultime-zoom" role="group" aria-label={`Morpion ultime : grille ${GRID_NAMES[focus]}`}>
            <SmallGrid state={state} g={focus} playable={playable} onPlay={onPlay} className="big"/>
            <div className="ultime-nav">
                <div className="ultime-map" role="group" aria-label="Carte des grilles">
                    {state.boards.map((b, g) => (
                        <button key={g} type="button" onClick={() => setFocus(g)} aria-pressed={g === focus}
                                aria-label={`Voir la grille ${GRID_NAMES[g]}${playable.includes(g) ? ", jouable" : ""}`}
                                className={`ultime-map-grid ${g === focus ? "focus" : ""} ${playable.includes(g) ? "playable" : ""} ${state.line?.includes(g) ? "line" : ""} ${b === "draw" ? "full" : ""}`}>
                            {state.cells.slice(g * 9, g * 9 + 9).map((cell, c) => (
                                <span key={c} className={`ultime-map-cell ${cell === 0 ? "x" : cell === 1 ? "o" : ""} ${state.last === g * 9 + c ? "last" : ""}`}/>
                            ))}
                            {(b === 0 || b === 1) && <span className="ultime-owner"><Mark seat={b}/></span>}
                        </button>
                    ))}
                </div>
                <p className="ultime-where">
                    <strong>Grille {GRID_NAMES[focus]}</strong>
                    {status && <span className={playable.includes(focus) ? "go" : ""}>{status}</span>}
                    {playable.length > 1 && !playable.includes(focus) && <small>Touche une grille allumée sur la carte.</small>}
                    {playable.length === 1 && forced !== focus && (
                        <button type="button" className="multi-btn small" onClick={() => setFocus(forced!)}>Aller à ma grille</button>
                    )}
                </p>
            </div>
        </div>
    );
}

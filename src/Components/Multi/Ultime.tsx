import {type CSSProperties, useEffect, useState, useSyncExternalStore} from "react";
import {ultimeOver, ultimePlayable, type UltimeState} from "../../../backend/src/utils/morpionUltime.ts";
import {MARK_CELL, type MarkMaterials, markMaterials} from "../../Services/markStyles.ts";
import {Mark, Strike} from "./Mark.tsx";
import {useBeforeMove, usePencil} from "./pencil.ts";

/**
 * Plateau du morpion ultime : 9 petites grilles en grand morpion.
 * Les petites grilles où l'on peut jouer s'allument (seulement pour le joueur dont c'est le tour) ; une grille gagnée
 * est recouverte par le grand signe de son gagnant ; le dernier coup est entouré.
 * `marks` : style des signes de chaque place (boutique), le même qu'au morpion. La glace scintille et le feu vacille sur les
 * grands signes et dans la grille zoomée ; les petites cases du plateau entier restent immobiles (voir Mark.scss).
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
type Drawn = { fresh: Fresh; materials: MarkMaterials };
// le coup qui se trace au crayon : sa case, puis le départ (ms) du grand signe et du trait final (voir pencil.ts)
type Fresh = { cell: number; ownerAt?: number; strikeAt: number } | null;
const played = (s: UltimeState) => s.cells.filter(c => c !== null).length;

export default function UltimeBoard({state, onPlay, small = false, you = -1, marks, onSettled}: Props & {
    you?: number; marks?: (string | null)[]; onSettled?: () => void;
}) {
    const zoomed = useZoomed();
    const materials = markMaterials(marks);
    const before = useBeforeMove(state, played, small);
    const cell = before ? state.last : null;
    const grid = cell === null ? null : state.boards[Math.floor(cell / 9)];
    const owner = grid === 0 || grid === 1 ? grid : null;
    const times = usePencil(before, before && {seat: before.turn, owner, line: state.line !== null},
        {winner: state.winner, over: ultimeOver(state), you, onSettled, materials});
    const fresh: Fresh = cell === null || !times ? null : {cell, ownerAt: owner === null ? undefined : times.ownerAt, strikeAt: times.strikeAt};
    const board = zoomed && !small ? <ZoomedBoard state={state} onPlay={onPlay} fresh={fresh} materials={materials}/>
        : <FullBoard state={state} onPlay={onPlay} small={small} fresh={fresh} materials={materials}/>;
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

function FullBoard({state, onPlay, small = false, fresh, materials}: Props & Drawn) {
    const playable = onPlay ? ultimePlayable(state) : [];
    return (
        <div className={`ultime-board ${small ? "small" : ""}`} role="grid" aria-label="Plateau du morpion ultime">
            {state.boards.map((_, g) => <SmallGrid key={g} state={state} g={g} playable={playable} onPlay={onPlay} fresh={fresh} materials={materials}/>)}
            {state.line && <Strike line={state.line} size={3} drawAt={fresh?.strikeAt} material={state.winner === null ? "pencil" : materials[state.winner]}/>}
        </div>
    );
}

// une petite grille : ses 9 cases, et le grand signe de son gagnant par-dessus
function SmallGrid({state, g, playable, onPlay, fresh, materials, className = ""}: Drawn & {
    state: UltimeState; g: number; playable: number[]; onPlay?: (cell: number) => void; className?: string;
}) {
    const owner = state.boards[g];
    // grille qui vient d'être gagnée : le grand signe se trace après le petit
    const ownerAt = fresh && Math.floor(fresh.cell / 9) === g ? fresh.ownerAt : undefined;
    return (
        <div data-sound="off" className={`ultime-small ${className} ${playable.includes(g) ? "playable" : ""} ${state.line?.includes(g) ? "line" : ""} ${owner === "draw" ? "full" : ""}`}>
            {state.cells.slice(g * 9, g * 9 + 9).map((cell, c) => {
                const i = g * 9 + c;
                const canPlay = playable.includes(g) && cell === null;
                return (
                    <button key={c} type="button" role="gridcell" disabled={!canPlay}
                            className={`ultime-cell ${state.last === i ? "last" : ""} ${canPlay ? "playable" : ""} ${cell === null ? "" : MARK_CELL[materials[cell]]}`}
                            aria-label={`Grille ${g + 1}, case ${c + 1}${cell === null ? "" : cell === 0 ? ", croix" : ", rond"}`}
                            onClick={() => onPlay?.(i)}>
                        {cell !== null && <Mark seat={cell} material={materials[cell]} tilt={i} drawAt={fresh?.cell === i ? 0 : undefined}/>}
                        {canPlay && className && <span className="morpion-ghost"><Mark seat={state.turn} material={materials[state.turn]} tilt={i}/></span>}
                    </button>
                );
            })}
            {(owner === 0 || owner === 1) && (
                <span className={`ultime-owner ${ownerAt === undefined ? "" : "drawing"} ${MARK_CELL[materials[owner]]}`} style={{"--at": `${ownerAt ?? 0}ms`} as CSSProperties}>
                    <Mark seat={owner} material={materials[owner]} tilt={g} drawAt={ownerAt}/>
                </span>
            )}
        </div>
    );
}

// Téléphone : la grille regardée en grand, la carte des 9 grilles pour changer
function ZoomedBoard({state, onPlay, fresh, materials}: Props & Drawn) {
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
            <SmallGrid key={focus} state={state} g={focus} playable={playable} onPlay={onPlay} fresh={fresh} materials={materials} className="big"/>
            <div className="ultime-nav">
                <div className="ultime-map" role="group" aria-label="Carte des grilles">
                    {state.boards.map((b, g) => (
                        <button key={g} type="button" onClick={() => setFocus(g)} aria-pressed={g === focus}
                                aria-label={`Voir la grille ${GRID_NAMES[g]}${playable.includes(g) ? ", jouable" : ""}`}
                                className={`ultime-map-grid ${g === focus ? "focus" : ""} ${playable.includes(g) ? "playable" : ""} ${state.line?.includes(g) ? "line" : ""} ${b === "draw" ? "full" : ""}`}>
                            {state.cells.slice(g * 9, g * 9 + 9).map((cell, c) => (
                                <span key={c} className={`ultime-map-cell ${cell === 0 ? "x" : cell === 1 ? "o" : ""} ${state.last === g * 9 + c ? "last" : ""}`}/>
                            ))}
                            {(b === 0 || b === 1) && <span className="ultime-owner"><Mark seat={b} material={materials[b]}/></span>}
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

import type {CSSProperties} from "react";
import {morpionFading, morpionOver, type MorpionState} from "../../../backend/src/utils/morpion.ts";
import {RUB_MS, STRIKE_MS, STROKES, useBeforeMove, usePencil} from "./pencil.ts";

/**
 * Plateau du morpion dans un salon : 3 × 3 cases (ou plus, réglage), éphémère : le signe qui va s'effacer est pâli ; croix (place 0) en bleu, ronds (place 1) en rose.
 * Le tour de jeu (à qui de jouer, envoi du coup) est géré par DuelPlay ; le plateau final, avec la ligne gagnante
 * allumée, est montré sur l'écran de résultat (Results).
 * Le dernier signe posé se trace au crayon (voir pencil.ts), puis un trait barre l'alignement ; en éphémère, l'ancien
 * signe est gommé.
 */

// drawAt : le signe se trace, à partir de ce moment (ms) ; tilt : numéro de la case, pour que deux signes ne soient pas
// posés exactement pareil
export function Mark({seat, drawAt, tilt = 0}: { seat: 0 | 1; drawAt?: number; tilt?: number }) {
    return (
        <svg viewBox="0 0 100 100" className={`morpion-mark ${seat === 0 ? "x" : "o"} ${drawAt === undefined ? "" : "drawing"}`}
             aria-label={seat === 0 ? "croix" : "rond"} style={{rotate: `${tilt * 37 % 13 - 6}deg`}}>
            {STROKES[seat].map(s => (
                <path key={s.d} d={s.d} pathLength={1} style={drawAt === undefined ? undefined : cssVars({"--at": `${drawAt + s.at}ms`, "--ms": `${s.ms}ms`})}/>
            ))}
        </svg>
    );
}

const cssVars = (vars: Record<string, string | number>) => vars as CSSProperties;

// Trait qui barre l'alignement, par-dessus une grille de `size` × `size` ; `drawAt` : il se trace à partir de ce moment
export function Strike({line, size, drawAt}: { line: number[]; size: number; drawAt?: number }) {
    const ends = [Math.min(...line), Math.max(...line)].map(i => [(i % size + 0.5) * 100, (Math.floor(i / size) + 0.5) * 100]);
    const [[x1, y1], [x2, y2]] = ends as [[number, number], [number, number]];
    const length = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / length * 34, dy = (y2 - y1) / length * 34;
    // légèrement courbé, comme à la main
    const bend = `${(x1 + x2) / 2 - dy * 0.25} ${(y1 + y2) / 2 + dx * 0.25}`;
    return (
        <svg viewBox={`0 0 ${size * 100} ${size * 100}`} className={`morpion-strike ${drawAt === undefined ? "" : "drawing"}`} aria-hidden>
            <path d={`M${x1 - dx} ${y1 - dy}Q${bend} ${x2 + dx} ${y2 + dy}`} pathLength={1}
                  style={drawAt === undefined ? undefined : cssVars({"--at": `${drawAt}ms`, "--ms": `${STRIKE_MS}ms`})}/>
        </svg>
    );
}

// Plateau seul ; sans `onPlay`, en lecture (plateau final sur l'écran de résultat)
export function MorpionBoard({state, onPlay, small = false, you = -1, onSettled}: {
    state: MorpionState; onPlay?: (cell: number) => void; small?: boolean; you?: number; onSettled?: () => void;
}) {
    const fading = morpionFading(state);
    const before = useBeforeMove(state, s => s.moves, small);
    const drawn = before ? state.order.at(-1) ?? null : null;
    const rubbed = before ? before.board.findIndex((c, i) => c !== null && state.board[i] === null) : -1;
    const times = usePencil(before, before && {seat: before.turn, line: state.line !== null, rub: rubbed >= 0},
        {winner: state.winner, over: morpionOver(state), you, onSettled});
    return (
        <div className={`morpion-board ${small ? "small" : ""} ${state.size > 5 ? "dense" : ""}`} data-sound="off"
             style={cssVars({"--size": state.size, "--strike": `${times?.strikeAt ?? 0}ms`})} role="grid" aria-label="Plateau du morpion">
            {state.board.map((cell, i) => {
                const playable = !!onPlay && cell === null;
                return (
                    <button key={i} type="button" role="gridcell"
                            className={`morpion-cell ${state.line?.includes(i) ? "line" : ""} ${playable ? "playable" : ""} ${fading === i ? "fading" : ""}`}
                            disabled={!playable} aria-label={`Case ${i + 1}${cell === null ? "" : cell === 0 ? ", croix" : ", rond"}${fading === i ? ", va s'effacer" : ""}`}
                            onClick={() => onPlay?.(i)}>
                        {cell !== null && <Mark seat={cell} tilt={i} drawAt={drawn === i ? 0 : undefined}/>}
                        {rubbed === i && cell === null && before && (
                            <span className="morpion-rubbed" style={cssVars({"--at": `${times?.rubAt ?? 0}ms`, "--ms": `${RUB_MS}ms`})}><Mark seat={before.board[i] as 0 | 1} tilt={i}/></span>
                        )}
                        {playable && <span className="morpion-ghost"><Mark seat={state.turn} tilt={i}/></span>}
                    </button>
                );
            })}
            {state.line && <Strike line={state.line} size={state.size} drawAt={before ? times?.strikeAt : undefined}/>}
        </div>
    );
}

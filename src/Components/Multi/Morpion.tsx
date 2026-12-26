import type {CSSProperties} from "react";
import {morpionFading, morpionOver, type MorpionState} from "../../../backend/src/utils/morpion.ts";
import {type MarkMaterial, markMaterial} from "../../Services/markStyles.ts";
import {Mark, Strike} from "./Mark.tsx";
import {RUB_MS, useBeforeMove, usePencil} from "./pencil.ts";

/**
 * Plateau du morpion dans un salon : 3 × 3 cases (ou plus, réglage), éphémère : le signe qui va s'effacer est pâli ; croix (place 0) en bleu, ronds (place 1) en rose.
 * Le tour de jeu (à qui de jouer, envoi du coup) est géré par DuelPlay ; le plateau final, avec la ligne gagnante
 * allumée, est montré sur l'écran de résultat (Results).
 * Le dernier signe posé se trace au crayon (voir pencil.ts), puis un trait barre l'alignement ; en éphémère, l'ancien
 * signe est gommé.
 * `marks` : style des signes de chaque place (boutique) ; tout le monde voit et entend la glace ou le feu de qui les a choisis.
 */

// ce que la matière du signe fait à sa case
const CELL: Record<MarkMaterial, string> = {pencil: "", ice: "iced", fire: "burning"};

const cssVars = (vars: Record<string, string | number>) => vars as CSSProperties;

// Plateau seul ; sans `onPlay`, en lecture (plateau final sur l'écran de résultat)
export function MorpionBoard({state, onPlay, small = false, you = -1, marks, onSettled}: {
    state: MorpionState; marks?: (string | null)[]; onPlay?: (cell: number) => void; small?: boolean; you?: number; onSettled?: () => void;
}) {
    const materials: [MarkMaterial, MarkMaterial] = [markMaterial(marks?.[0]), markMaterial(marks?.[1])];
    const fading = morpionFading(state);
    const before = useBeforeMove(state, s => s.moves, small);
    const drawn = before ? state.order.at(-1) ?? null : null;
    const rubbed = before ? before.board.findIndex((c, i) => c !== null && state.board[i] === null) : -1;
    const times = usePencil(before, before && {seat: before.turn, line: state.line !== null, rub: rubbed >= 0},
        {winner: state.winner, over: morpionOver(state), you, onSettled, materials});
    return (
        <div className={`morpion-board ${small ? "small" : ""} ${state.size > 5 ? "dense" : ""}`} data-sound="off"
             style={cssVars({"--size": state.size, "--strike": `${times?.strikeAt ?? 0}ms`})} role="grid" aria-label="Plateau du morpion">
            {state.board.map((cell, i) => {
                const playable = !!onPlay && cell === null;
                return (
                    <button key={i} type="button" role="gridcell"
                            className={`morpion-cell ${state.line?.includes(i) ? "line" : ""} ${playable ? "playable" : ""} ${fading === i ? "fading" : ""} ${cell === null ? "" : CELL[materials[cell]]}`}
                            disabled={!playable} aria-label={`Case ${i + 1}${cell === null ? "" : cell === 0 ? ", croix" : ", rond"}${fading === i ? ", va s'effacer" : ""}`}
                            onClick={() => onPlay?.(i)}>
                        {cell !== null && <Mark seat={cell} material={materials[cell]} tilt={i} drawAt={drawn === i ? 0 : undefined}/>}
                        {rubbed === i && cell === null && before && (
                            <span className={`morpion-rubbed ${materials[before.board[i] as 0 | 1]}`} style={cssVars({"--at": `${times?.rubAt ?? 0}ms`, "--ms": `${RUB_MS}ms`})}>
                                <Mark seat={before.board[i] as 0 | 1} material={materials[before.board[i] as 0 | 1]} tilt={i}/>
                            </span>
                        )}
                        {playable && <span className="morpion-ghost"><Mark seat={state.turn} material={materials[state.turn]} tilt={i}/></span>}
                    </button>
                );
            })}
            {state.line && <Strike line={state.line} size={state.size} drawAt={before ? times?.strikeAt : undefined}
                                    material={state.winner === null ? "pencil" : materials[state.winner]}/>}
        </div>
    );
}

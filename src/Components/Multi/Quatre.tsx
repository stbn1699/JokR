import "./Quatre.scss";
import {type CSSProperties, useEffect, useId, useRef, useState} from "react";
import {FaEject} from "react-icons/fa";
import {quatreCanEject, quatreOver, type QuatreState} from "../../../backend/src/utils/quatreEnLigne.ts";
import {DISC_SOUNDS} from "../../Services/discSounds.ts";
import {discMaterials} from "../../Services/discStyles.ts";
import {sound} from "../../Services/sound.ts";
import {Disc, DiscBurst, DiscDefs, DiscLight} from "./Disc.tsx";
import {dropMs, EJECT_MS, landingMs, type QuatreMotion, quatreMotion} from "./quatreMotion.ts";

/**
 * Plateau du quatre en ligne, dessiné en SVG (une case = 100 unités) : le fond, les jetons, puis la plaque percée par
 * devant. Les jetons tombent donc vraiment derrière la plaque, et restent ronds à toutes les tailles.
 * - Jaune à étoile : place 0 ; rouge à anneau : place 1 (le motif les distingue sans la couleur).
 * - À mon tour, un jeton attend au-dessus de la grille et suit la colonne survolée ; la case d'arrivée est cerclée.
 * - `discs` : jetons de chaque place (boutique) ; tout le monde les voit et les entend. Leurs petits effets sont dans une
 *   couche HTML par-dessus le SVG, absente des plateaux finaux et des très grandes grilles.
 * - Ce qui bouge (chute, retrait, grille vidée entre deux parties) vient de quatreMotion.ts, avec les sons.
 * - Éjection : sous chaque colonne dont le jeton du bas est à moi, un bouton le retire.
 * - Récolte : les points de chacun au-dessus, les jetons alignés cerclés, « +1 » quand un jeton marque.
 * Sans `onPlay` : en lecture (tour de l'adversaire, spectateur). `small` : plateau final, sans animation.
 * `onSettled` : appelé quand la partie est finie et que le dernier coup s'est vu.
 */
type QuatreProps = { state: QuatreState; onPlay?: (move: number) => void; small?: boolean; you?: number; discs?: (string | null)[]; onSettled?: () => void };

const CELL = 100, HOLE = 41;
// marges autour des cases : le jeton qui attend au-dessus, les montants, le socle
const TOP = 112, SIDE = 28, BOTTOM = 48, TOP_SMALL = 18;
const WAIT_Y = -62;
// temps laissé pour voir l'alignement avant l'écran de résultat
const END_MS = 2400;
// au-delà, trop de jetons pour que chacun scintille
const MAX_LIT = 60;
// écart entre deux jetons de l'alignement qui s'allument
const LINE_STEP = 90;

const cssVars = (vars: Record<string, string | number>) => vars as CSSProperties;

// Plaque percée : un rectangle arrondi et un trou rond par case (evenodd)
const hole = (x: number, y: number) => `M${x - HOLE} ${y}a${HOLE} ${HOLE} 0 1 0 ${2 * HOLE} 0a${HOLE} ${HOLE} 0 1 0 ${-2 * HOLE} 0Z`;

// Bande de la plaque au-dessus d'une colonne, percée elle aussi
const columnPath = (col: number, rows: number) => `M${col * CELL} -12H${(col + 1) * CELL}V${rows * CELL + 12}H${col * CELL}Z`
    + Array.from({length: rows}, (_, r) => hole((col + 0.5) * CELL, (r + 0.5) * CELL)).join("");

function platePath(cols: number, rows: number): string {
    const w = cols * CELL, h = rows * CELL, m = 14, r = 30;
    const plate = `M${-m + r} ${-m}H${w + m - r}A${r} ${r} 0 0 1 ${w + m} ${-m + r}V${h + m}H${-m}V${-m + r}A${r} ${r} 0 0 1 ${-m + r} ${-m}Z`;
    const holes = Array.from({length: cols * rows}, (_, i) => hole((i % cols + 0.5) * CELL, (Math.floor(i / cols) + 0.5) * CELL));
    return plate + holes.join("");
}

const isTouch = (type: string) => type === "touch";

export default function QuatreBoard({state, onPlay, small = false, you = -1, discs, onSettled}: QuatreProps) {
    const id = useId();
    const {cols, rows} = state;
    const materials = discMaterials(discs);
    const [yellow, red] = materials;
    useEffect(() => {
        if (small) return;
        DISC_SOUNDS[yellow].load();
        DISC_SOUNDS[red].load();
    }, [small, yellow, red]);
    const [hover, setHover] = useState<number | null>(null);
    // colonne que je viens de jouer : le jeton y reste jusqu'à ce que le serveur réponde
    const [armed, setArmed] = useState<number | null>(null);
    // dernier mouvement ; le salon renvoie un nouvel objet à chaque changement (joueur hors ligne…), seul un coup compte
    const [shown, setShown] = useState<{ state: QuatreState; motion: QuatreMotion | null; step: number }>({state, motion: null, step: 0});
    if (shown.state.moves !== state.moves || shown.state.cols !== cols || shown.state.rows !== rows) {
        setShown({state, motion: small ? null : quatreMotion(shown.state, state), step: shown.step + 1});
        setArmed(null);
    }
    const {motion, step} = shown;
    const over = quatreOver(state);
    const landing = landingMs(motion);

    // Sons du mouvement, puis de l'alignement une fois le jeton posé
    const {winner, line} = state;
    useEffect(() => {
        if (!motion) return;
        if (motion.kind === "drop") sound.game(DISC_SOUNDS[materials[state.cells[motion.cell] ?? 0]].drop, motion.rows);
        else if (motion.kind === "eject") sound.game(DISC_SOUNDS[materials[motion.seat]].eject);
        else for (const seat of [0, 1] as const) {
            const count = motion.cells.filter(c => c === seat).length;
            if (count > 0) sound.game(DISC_SOUNDS[materials[seat]].release, count);
        }
        const timers: number[] = [];
        const later = (ms: number, play: () => void) => timers.push(window.setTimeout(play, ms));
        if (line) later(landing + 120, () => sound.game("align", line.length));
        else if (motion.kind === "drop" && motion.scored > 0) later(landing + 80, () => sound.game("align", 3));
        if (winner !== null) later(landing + 700, () => you < 0 || you === winner ? sound.play("victory") : sound.game("lose"));
        return () => timers.forEach(t => window.clearTimeout(t));
        // eslint-disable-next-line react-hooks/exhaustive-deps -- un mouvement ne sonne qu'une fois
    }, [step]);

    // Partie finie : l'écran de résultat attend la fin du dernier coup (tout de suite si la partie a été interrompue)
    const settled = useRef(onSettled);
    useEffect(() => {
        settled.current = onSettled;
    }, [onSettled]);
    const waiting = onSettled !== undefined;
    useEffect(() => {
        if (!waiting) return;
        const timer = window.setTimeout(() => settled.current?.(), over && motion ? landing + END_MS : 0);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- compté depuis la fin de la partie
    }, [waiting]);

    const top = small ? TOP_SMALL : TOP;
    const width = cols * CELL + 2 * SIDE, height = rows * CELL + top + BOTTOM;
    const columns = Array.from({length: cols}, (_, c) => c);
    const x = (i: number) => (i % cols + 0.5) * CELL, y = (i: number) => (Math.floor(i / cols) + 0.5) * CELL;
    const free = (col: number) => {
        for (let r = rows - 1; r >= 0; r--) if (state.cells[r * cols + col] === null) return r * cols + col;
        return null;
    };

    const ghostCol = hover ?? armed ?? Math.floor(cols / 2);
    const target = onPlay && hover !== null ? free(hover) : null;
    const marked = state.line ?? state.harvest;
    const play = (move: number) => {
        setArmed(move % cols);
        onPlay?.(move);
    };

    // mouvement d'un jeton de la grille : [classe, variables]
    const moving = (i: number): [string, CSSProperties | undefined] => {
        if (motion?.kind === "drop" && motion.cell === i) return ["dropping", cssVars({"--fall": `${WAIT_Y - y(i)}px`, "--ms": `${dropMs(motion.rows)}ms`})];
        if (motion?.kind === "eject" && i % cols === motion.col) return ["dropping", cssVars({"--fall": `${-CELL}px`, "--ms": `${EJECT_MS}ms`})];
        return ["", undefined];
    };

    return (
        <div className={`quatre ${small ? "small" : ""} ${over ? "over" : ""}`} style={cssVars({"--ratio": width / height, "--land": `${landing}ms`})}>
            {state.variant === "recolte" && (
                <p className="duel-count"><span className="yellow">● {state.points[0]}</span> alignements <span className="red">{state.points[1]} ●</span></p>
            )}
            <div className="quatre-board" onPointerLeave={() => setHover(null)}>
                <svg viewBox={`${-SIDE} ${-top} ${width} ${height}`} aria-hidden>
                    <defs>
                        <DiscDefs id={id} materials={materials}/>
                        <linearGradient id={`${id}-plate`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5b9bff"/><stop offset="0.5" stopColor="#3474ee"/><stop offset="1" stopColor="#2356c8"/></linearGradient>
                        <linearGradient id={`${id}-base`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3f7df2"/><stop offset="1" stopColor="#173f9f"/></linearGradient>
                    </defs>

                    <rect x={-10} y={-10} width={cols * CELL + 20} height={rows * CELL + 20} rx={26} className="quatre-back"/>

                    {/* jetons, derrière la plaque */}
                    {motion?.kind === "release" && motion.cells.map((seat, i) => seat !== null && (
                        <g key={`out-${step}-${i}`} transform={`translate(${x(i)} ${y(i)})`}>
                            <g className="quatre-out" style={cssVars({"--fall": `${rows * CELL + 100 - y(i)}px`, "--ms": `${420 + 40 * (i % 3)}ms`, "--wait": `${(rows - 1 - Math.floor(i / cols)) * 45}ms`})}><Disc seat={seat} id={id} material={materials[seat]}/></g>
                        </g>
                    ))}
                    {motion?.kind === "eject" && (
                        <g key={`eject-${step}`} transform={`translate(${(motion.col + 0.5) * CELL} ${(rows - 0.5) * CELL})`}>
                            <g className="quatre-out" style={cssVars({"--fall": "160px", "--ms": "260ms", "--wait": "0ms"})}><Disc seat={motion.seat} id={id} material={materials[motion.seat]}/></g>
                        </g>
                    )}
                    {state.cells.map((seat, i) => {
                        if (seat === null) return null;
                        const [cls, style] = moving(i);
                        return (
                            <g key={cls ? `${i}-${step}` : i} transform={`translate(${x(i)} ${y(i)})`} className={state.line && !state.line.includes(i) ? "quatre-dim" : ""}>
                                <g className={cls} style={style}><Disc seat={seat} id={id} material={materials[seat]}/></g>
                            </g>
                        );
                    })}
                    {!small && (onPlay || armed !== null) && (
                        <g className="quatre-ghost" style={{transform: `translate(${(ghostCol + 0.5) * CELL}px, ${WAIT_Y}px)`}}>
                            <g className={hover === null && armed === null ? "idle" : ""}><Disc seat={state.turn} id={id} material={materials[state.turn]}/></g>
                        </g>
                    )}

                    {/* montants, plaque percée et socle */}
                    {[-SIDE + 4, cols * CELL + 6].map(px => <rect key={px} x={px} y={-26} width={18} height={rows * CELL + 50} rx={9} className="quatre-post" fill={`url(#${id}-base)`}/>)}
                    <path d={platePath(cols, rows)} fillRule="evenodd" fill={`url(#${id}-plate)`} className="quatre-plate"/>
                    {target !== null && <path d={columnPath(target % cols, rows)} fillRule="evenodd" className="quatre-lit"/>}
                    {state.cells.map((_, i) => <circle key={i} cx={x(i)} cy={y(i)} r={HOLE + 2} className="quatre-rim"/>)}
                    {target !== null && <circle cx={x(target)} cy={y(target)} r={HOLE - 7} className={`quatre-target seat-${state.turn}`}/>}
                    <rect x={-SIDE + 3} y={rows * CELL + 12} width={width - 6} height={28} rx={12} className="quatre-base" fill={`url(#${id}-base)`}/>

                    {/* par-dessus : dernier coup, alignement, points */}
                    {!small && !state.line && state.last !== null && (
                        <circle key={`last-${step}`} cx={x(state.last)} cy={y(state.last)} r={HOLE - 1} className="quatre-last"/>
                    )}
                    {marked.map((i, n) => (
                        <circle key={i} cx={x(i)} cy={y(i)} r={HOLE} className="quatre-win" style={cssVars({"--wait": `${state.line ? n * LINE_STEP : 0}ms`})}/>
                    ))}
                    {motion?.kind === "drop" && motion.scored > 0 && (
                        <text key={`plus-${step}`} x={x(motion.cell)} y={y(motion.cell) + 16} className="quatre-plus">+{motion.scored}</text>
                    )}
                </svg>

                {!small && cols * rows <= MAX_LIT && state.cells.map((seat, i) => {
                    if (seat === null || (state.line && !state.line.includes(i))) return null;
                    const [cls] = moving(i);
                    return (
                        <div key={cls ? `${i}-${step}` : i} className={`disc-over ${cls ? "landing" : ""}`} aria-hidden
                             style={{left: `${(x(i) + SIDE) / width * 100}%`, top: `${(y(i) + top) / height * 100}%`, width: `${CELL / width * 100}%`}}>
                            <DiscLight material={materials[seat]} seat={seat} n={i}/>
                            {motion?.kind === "drop" && motion.cell === i && <DiscBurst material={materials[seat]} seat={seat}/>}
                        </div>
                    );
                })}

                <div className="quatre-cols" role="group" aria-label="Plateau du quatre en ligne"
                     style={{left: `${SIDE / width * 100}%`, right: `${SIDE / width * 100}%`, gridTemplateColumns: `repeat(${cols}, 1fr)`}}>
                    {columns.map(col => {
                        const filled = columnText(state, col);
                        return (
                            <button key={col} type="button" disabled={!onPlay || free(col) === null} data-sound="off"
                                    aria-label={`Colonne ${col + 1}, ${filled}`} onClick={() => play(col)}
                                    onPointerEnter={e => !isTouch(e.pointerType) && setHover(col)} onFocus={e => e.currentTarget.matches(":focus-visible") && setHover(col)}
                                    onBlur={() => setHover(null)}/>
                        );
                    })}
                </div>
            </div>
            {state.variant === "ejection" && !small && (
                <div className="quatre-ejects" style={{gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, paddingInline: `${SIDE / width * 100}%`}}
                     role="group" aria-label="Retirer un de tes jetons du bas">
                    {columns.map(col => (
                        <button key={col} type="button" disabled={!onPlay || !quatreCanEject(state, state.turn, col)} data-sound="off"
                                title="Retirer ton jeton du bas" aria-label={`Retirer le jeton du bas de la colonne ${col + 1}`}
                                onClick={() => onPlay?.(cols + col)}><FaEject aria-hidden/></button>
                    ))}
                </div>
            )}
        </div>
    );
}

// Contenu d'une colonne pour les lecteurs d'écran, de bas en haut
function columnText({cells, cols, rows}: QuatreState, col: number): string {
    const discs = Array.from({length: rows}, (_, k) => cells[(rows - 1 - k) * cols + col]).filter(c => c !== null);
    return discs.length ? `de bas en haut : ${discs.map(c => c === 0 ? "jaune" : "rouge").join(", ")}` : "vide";
}

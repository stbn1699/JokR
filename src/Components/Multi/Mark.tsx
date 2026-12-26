import "./Mark.scss";
import {type CSSProperties, useId} from "react";
import type {MarkMaterial} from "../../Services/markStyles.ts";
import {BAR, type Facet, GLINT, RING} from "./iceArt.ts";
import {markMs, STRIKE_MS, STROKES} from "./pencil.ts";

/**
 * Signes du morpion : la croix (place 0) et le rond (place 1), et le trait qui barre l'alignement, au crayon ou en glace
 * (style de la boutique, voir Services/markStyles.ts).
 * Un signe qui vient d'être posé se trace : au crayon, le trait lui-même s'allonge ; en glace, un masque de même tracé et
 * de mêmes durées (pencil.ts) découvre le bloc taillé, puis des éclats sautent.
 */

const cssVars = (vars: Record<string, string | number>) => vars as CSSProperties;

type MarkProps = { seat: 0 | 1; drawAt?: number; tilt?: number; material?: MarkMaterial };

// drawAt : le signe se trace, à partir de ce moment (ms) ; tilt : numéro de la case, pour que deux signes ne soient pas
// posés exactement pareil
export function Mark({seat, drawAt, tilt = 0, material = "pencil"}: MarkProps) {
    const props = {
        viewBox: "0 0 100 100", "aria-label": seat === 0 ? "croix" : "rond", style: {rotate: `${tilt * 37 % 13 - 6}deg`},
        className: `morpion-mark ${seat === 0 ? "x" : "o"} ${material === "ice" ? "ice" : drawAt === undefined ? "" : "drawing"}`,
    };
    if (material === "ice") return <svg {...props}><Ice seat={seat} drawAt={drawAt}/></svg>;
    return (
        <svg {...props}>
            {STROKES[seat].map(s => (
                <path key={s.d} d={s.d} pathLength={1} style={drawAt === undefined ? undefined : cssVars({"--at": `${drawAt + s.at}ms`, "--ms": `${s.ms}ms`})}/>
            ))}
        </svg>
    );
}

const Facets = ({facets}: { facets: Facet[] }) => facets.map(f => (
    <path key={f.d} d={f.d} fill={f.light > 0 ? "#fff" : "#0b3a75"} fillOpacity={Math.abs(f.light) * (f.light > 0 ? 0.62 : 0.4)}/>
));

// reflets (x, y, taille) et éclats qui sautent (direction, taille)
const GLINTS: Record<0 | 1, [number, number, number][]> = {0: [[27, 24, 1], [73, 71, 0.7]], 1: [[27, 31, 1], [76, 62, 0.7]]};
const SHARDS = [[-34, -22, 1], [30, -30, 0.8], [38, 14, 1.1], [-26, 32, 0.9], [8, 40, 0.7], [-40, 6, 0.6]] as const;

function Ice({seat, drawAt}: { seat: 0 | 1; drawAt?: number }) {
    const id = useId();
    const drawn = drawAt !== undefined;
    const end = (drawAt ?? 0) + markMs(seat);
    return (
        <>
            <defs>
                <linearGradient id={`${id}-ice`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" className="ice-light"/><stop offset="0.5" className="ice-mid"/><stop offset="1" className="ice-deep"/>
                </linearGradient>
                {drawn && STROKES[seat].map((s, i) => (
                    <mask key={s.d} id={`${id}-m${i}`} maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120" className="drawing">
                        <path d={s.d} pathLength={1} className="ice-mask" style={cssVars({"--at": `${drawAt + s.at}ms`, "--ms": `${s.ms}ms`})}/>
                    </mask>
                ))}
            </defs>
            {seat === 0 ? [-45, 45].map((turn, i) => (
                <g key={turn} mask={drawn ? `url(#${id}-m${i})` : undefined}>
                    <g transform={`translate(50 50) rotate(${turn})`}>
                        <path d={BAR.outline} fill={`url(#${id}-ice)`} className="ice-block"/>
                        <Facets facets={BAR.facets}/>
                        <path d={BAR.cracks} className="ice-cracks"/>
                    </g>
                </g>
            )) : (
                <g mask={drawn ? `url(#${id}-m0)` : undefined}>
                    <path d={RING.outline} fillRule="evenodd" fill={`url(#${id}-ice)`} className="ice-block"/>
                    <Facets facets={RING.facets}/>
                    <path d={RING.cracks} className="ice-cracks"/>
                </g>
            )}
            {GLINTS[seat].map(([x, y, size], i) => (
                <g key={i} transform={`translate(${x} ${y}) scale(${size})`}>
                    <path d={GLINT} className={`ice-glint ${drawn ? "fresh" : ""}`} style={cssVars({"--at": `${end + i * 130}ms`})}/>
                </g>
            ))}
            {drawn && SHARDS.map(([x, y, size], i) => (
                <path key={i} d={`M${50 - 4 * size} ${50 + 3 * size}L50 ${50 - 5 * size}L${50 + 4 * size} ${50 + 2 * size}Z`} className="ice-shard"
                      style={cssVars({"--at": `${end - 40}ms`, "--dx": `${x}px`, "--dy": `${y}px`, "--turn": `${(i % 2 ? 1 : -1) * (120 + i * 30)}deg`})}/>
            ))}
        </>
    );
}

// Trait qui barre l'alignement, par-dessus une grille de `size` × `size` ; `drawAt` : il se trace à partir de ce moment
export function Strike({line, size, drawAt, material = "pencil"}: { line: number[]; size: number; drawAt?: number; material?: MarkMaterial }) {
    const ends = [Math.min(...line), Math.max(...line)].map(i => [(i % size + 0.5) * 100, (Math.floor(i / size) + 0.5) * 100]);
    const [[x1, y1], [x2, y2]] = ends as [[number, number], [number, number]];
    const length = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / length * 34, dy = (y2 - y1) / length * 34;
    // légèrement courbé, comme à la main ; la glace se fend en zigzag
    const bend = `${(x1 + x2) / 2 - dy * 0.25} ${(y1 + y2) / 2 + dx * 0.25}`;
    const ice = material === "ice";
    const fissure = [0.13, 0.27, 0.4, 0.55, 0.68, 0.84].map((t, i) => {
        const off = (i % 2 ? -0.13 : 0.13) * (i % 3 ? 1 : 0.6);
        return `L${(x1 - dx + (x2 - x1 + 2 * dx) * t - dy * off).toFixed(1)} ${(y1 - dy + (y2 - y1 + 2 * dy) * t + dx * off).toFixed(1)}`;
    }).join("");
    const d = ice ? `M${x1 - dx} ${y1 - dy}${fissure}L${x2 + dx} ${y2 + dy}` : `M${x1 - dx} ${y1 - dy}Q${bend} ${x2 + dx} ${y2 + dy}`;
    const style = drawAt === undefined ? undefined : cssVars({"--at": `${drawAt}ms`, "--ms": `${STRIKE_MS}ms`});
    return (
        <svg viewBox={`0 0 ${size * 100} ${size * 100}`} className={`morpion-strike ${ice ? "ice" : ""} ${drawAt === undefined ? "" : "drawing"}`} aria-hidden>
            {ice && <path d={d} pathLength={1} style={style} className="under"/>}
            <path d={d} pathLength={1} style={style}/>
        </svg>
    );
}

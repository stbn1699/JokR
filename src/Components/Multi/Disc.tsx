import "./Disc.scss";
import type {CSSProperties, ReactNode} from "react";
import type {DiscMaterial, DiscMaterials} from "../../Services/discStyles.ts";
import {
    BISCUIT_EDGE, BISCUIT_HOLES, type Facet, FIRE_CRUST, GEM_FACETS, GEM_TABLE, GLINT, ICE_CRACKS, ICE_FACETS, STAR, SUGAR,
} from "./discArt.ts";

/**
 * Jeton du quatre en ligne, centré en (0, 0) dans un SVG où une case fait 100, dans la matière choisie dans la boutique
 * (Services/discStyles.ts). Place 0 : jaune à étoile ; place 1 : rouge à anneau, quelle que soit la matière.
 * Le SVG doit contenir <DiscDefs> avec le même `id` : les dégradés n'y sont écrits qu'une fois.
 */

// dégradé de chaque matière et de chaque place : du clair (en haut à gauche) au sombre
const COLORS: Record<DiscMaterial, [string[], string[]]> = {
    classic: [["#ffe9a0", "#ffd04f", "#eba31d"], ["#ffa9a6", "#f8676b", "#d23a4c"]],
    ice: [["#fffdf0", "#ffe88f", "#f0bd3c"], ["#ffe6e6", "#ff7f86", "#d8323f"]],
    fire: [["#fffbd0", "#ffc62e", "#f07c0c"], ["#ffc9a8", "#fb4436", "#b80f2a"]],
    metal: [["#fff6c9", "#f3c33c", "#a8730e"], ["#ffc9ae", "#dc6245", "#8a2a1e"]],
    biscuit: [["#ffe7ae", "#f0bd62", "#cc8730"], ["#dd8a68", "#bf5a45", "#8f3430"]],
    gem: [["#fff3a8", "#ffc21f", "#d98200"], ["#ff9aa8", "#ee2446", "#9c0828"]],
};

export function DiscDefs({id, materials}: { id: string; materials: DiscMaterials }) {
    return materials.map((material, seat) => (
        <radialGradient key={seat} id={`${id}-disc${seat}`} cx="0.4" cy="0.32" r="0.75">
            {COLORS[material][seat]!.map((color, i) => <stop key={i} offset={[0, 0.55, 1][i]} stopColor={color}/>)}
        </radialGradient>
    ));
}

const facets = (list: Facet[]) => list.map((f, i) => (
    <path key={i} d={f.d} fill={f.light > 0 ? "#fff" : "#3b0a12"} opacity={(Math.abs(f.light) * (f.light > 0 ? 0.62 : 0.34)).toFixed(2)}/>
));

const emblem = (seat: 0 | 1, className = "mark") =>
    seat === 0 ? <polygon points={STAR} className={className}/> : <circle r={14} className={`${className} ring`}/>;

const SHINE = <path d="M-30 -20 A36 36 0 0 1 8 -35" className="shine"/>;

const DETAILS: Record<DiscMaterial, (seat: 0 | 1) => ReactNode> = {
    classic: seat => <><circle r={31} className="groove"/>{emblem(seat)}{SHINE}</>,
    ice: seat => <>{facets(ICE_FACETS)}<path d={ICE_CRACKS} className="cracks"/>{emblem(seat)}{SHINE}</>,
    fire: seat => <><path d={FIRE_CRUST} className="crust"/>{emblem(seat, "mark hot")}</>,
    metal: seat => (
        <>
            <circle r={41.5} className="reeds"/>
            <circle r={34} className="groove"/>
            <g transform="translate(-1.4 -1.6)">{emblem(seat, "mark high")}</g>
            <g transform="translate(1.4 1.6)">{emblem(seat, "mark low")}</g>
            {emblem(seat)}
            {SHINE}
        </>
    ),
    biscuit: seat => (
        <>
            {seat === 0
                ? BISCUIT_HOLES.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.7} className="hole"/>)
                : <><circle r={32} className="jam"/><path d="M-22 -13A26 26 0 0 1 -2 -25" className="shine"/></>}
            {emblem(seat)}
            {seat === 0 && SUGAR.map(([x, y], i) => <rect key={i} x={x} y={y} width={2.8} height={2.8} transform={`rotate(${i * 25} ${x} ${y})`} className="sugar"/>)}
        </>
    ),
    gem: seat => <>{facets(GEM_FACETS)}<path d={GEM_TABLE} className="table"/><path d="M-17 -17L-4 -23L-20 2Z" className="gleam"/>{emblem(seat)}</>,
};

export function Disc({seat, id, material}: { seat: 0 | 1; id: string; material: DiscMaterial }) {
    const fill = `url(#${id}-disc${seat})`;
    return (
        <g className={`quatre-disc seat-${seat} ${material}`}>
            {material === "biscuit" ? <path d={BISCUIT_EDGE} fill={fill} className="edge"/> : <circle r={45} fill={fill} className="edge"/>}
            {DETAILS[material](seat)}
        </g>
    );
}

const vars = (v: Record<string, string>) => v as CSSProperties;

/**
 * Ce qui vit sur un jeton posé, par-dessus la grille : un éclat (glace, pierre), un reflet (métal), une lueur et de
 * petites flammes (feu). En HTML et non dans le SVG : seules l'opacité et la position changent, sans redessiner la grille.
 * `n` : la case, pour que chacun ait son rythme. Le plastique et les biscuits ne bougent pas.
 */
export function DiscLight({material, seat, n}: { material: DiscMaterial; seat: 0 | 1; n: number }) {
    if (material === "classic" || material === "biscuit") return null;
    const rhythm = vars({"--rhythm": `${(4.2 + n * 1.7 % 3.4).toFixed(1)}s`, "--from": `${(-(n * 2.3) % 7).toFixed(1)}s`, "--glint": GLINT});
    if (material === "fire") {
        return (
            <span className={`disc-light fire seat-${seat}`} style={rhythm}>
                <i className="glow"/>
                <svg viewBox="-50 -50 100 100"><path d="M-17 27C-21 13 -12 8 -13 -4C-5 2 -4 9 -3 14C0 5 -2 -6 3 -15C6 -3 9 4 9 13C12 9 13 5 13 1C19 11 21 19 16 27Z"/></svg>
            </span>
        );
    }
    return <span className={`disc-light ${material}`} style={rhythm}>{material === "metal" ? <i className="sheen"/> : <><i className="glint a"/><i className="glint b"/></>}</span>;
}

// Ce qui saute quand le jeton touche le fond : éclats, étincelles ou miettes
const CHIPS = [[-34, -26], [-22, -44], [-6, -34], [12, -48], [26, -32], [38, -20]] as const;

export function DiscBurst({material, seat}: { material: DiscMaterial; seat: 0 | 1 }) {
    if (material === "classic") return null;
    return (
        <span className={`disc-burst ${material} seat-${seat}`}>
            {CHIPS.map(([x, y], i) => <i key={i} style={vars({"--x": `${x * 1.6}%`, "--y": `${y * 1.6}%`, "--turn": `${i * 70 - 160}deg`})}/>)}
        </span>
    );
}

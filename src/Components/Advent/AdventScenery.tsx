/**
 * Décor de la page du calendrier de l'avent : derrière tout le reste, il remplit l'écran.
 * - Un ciel de nuit avec des étoiles et la lune, des collines enneigées
 * - Deux grands sapins décorés (guirlande dorée, boules qui scintillent, étoile au sommet) et des cadeaux à leur pied,
 *   quelques petits sapins au loin
 * - En haut, une guirlande de lumières qui clignotent, et des boules suspendues dans les coins
 * Tout est dessiné en SVG et en CSS (rien à charger). Les positions « au hasard » sont fixes (même dessin à chaque fois).
 * Le dessin remplit l'écran en gardant sa hauteur : sur un écran en hauteur (téléphone), seule une bande du milieu
 * se voit, alors les sapins et les cadeaux s'y rapprochent, plus bas, et la lune disparaît (LAYOUTS.portrait).
 */

// Écran plus haut que large : la mise en page « téléphone » du décor
const PORTRAIT_QUERY = "(max-aspect-ratio: 1/1)";
const subscribePortrait = (listener: () => void) => {
    const media = window.matchMedia(PORTRAIT_QUERY);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
};
const usePortrait = () => useSyncExternalStore(subscribePortrait, () => window.matchMedia(PORTRAIT_QUERY).matches, () => false);

// Positions des éléments du décor (unités du dessin, 1600 × 900) : écran large, puis écran en hauteur, où seule la
// bande du milieu (environ x 570 à 1030) se voit
const LAYOUTS = {
    wide: {bigTree: {x: 230, h: 620, w: 380}, smallTree: {x: 1385, h: 500, w: 310}, moon: {x: 1290, y: 150},
        gifts: [[120, "#dc2626", "#facc15", 70, 55], [330, "#2563eb", "#f8fafc", 84, 64], [255, "#16a34a", "#fecaca", 52, 40],
            [1300, "#facc15", "#dc2626", 64, 50], [1470, "#be185d", "#fef3c7", 76, 58]]},
    // pas de lune : elle passerait derrière le titre
    portrait: {bigTree: {x: 640, h: 470, w: 290}, smallTree: {x: 975, h: 330, w: 220}, moon: null,
        gifts: [[600, "#dc2626", "#facc15", 50, 40], [700, "#2563eb", "#f8fafc", 58, 46], [800, "#16a34a", "#fecaca", 44, 34],
            [900, "#facc15", "#dc2626", 52, 40], [1010, "#be185d", "#fef3c7", 46, 36]]},
} as const;

import {type ReactNode, useSyncExternalStore} from "react";

// Nombre pseudo-aléatoire fixe pour (seed) : le décor ne change pas d'une visite à l'autre
const noise = (seed: number) => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
};

const BAUBLES = ["#dc2626", "#facc15", "#3b82f6", "#e5e7eb", "#db2777", "#f97316"];

type FirProps = { x: number; base: number; height: number; width: number; tiers?: number; decorated?: boolean; seed?: number };

// Un sapin : des étages de branches (triangles au bas arrondi) sur un tronc, décoré ou non
function Fir({x, base, height, width, tiers = 5, decorated = false, seed = 1}: FirProps) {
    const trunkH = height * 0.07;
    const top = base - height;
    const tierH = (height - trunkH) / tiers;
    const parts: ReactNode[] = [];
    const lights: ReactNode[] = [];

    for (let i = 0; i < tiers; i++) {
        // chaque étage commence un peu dans le précédent, et s'élargit vers le bas
        const tierTop = top + i * tierH * 0.92;
        const tierBottom = top + (i + 1) * tierH + tierH * 0.15;
        const half = (width / 2) * (0.35 + 0.65 * ((i + 1) / tiers));
        const sag = tierH * 0.22;
        const d = `M${x} ${tierTop}L${x + half} ${tierBottom}Q${x} ${tierBottom + sag} ${x - half} ${tierBottom}Z`;
        parts.push(<path key={`t${i}`} d={d} fill={i % 2 ? "#14532d" : "#166534"}/>);
        // ombre sur la moitié droite, neige le long du bord
        parts.push(<path key={`s${i}`} d={`M${x} ${tierTop}L${x + half} ${tierBottom}Q${x + half * 0.5} ${tierBottom + sag * 0.9} ${x} ${tierBottom + sag}Z`}
                         fill="rgba(0, 0, 0, 0.18)"/>);
        parts.push(<path key={`n${i}`} d={`M${x - half} ${tierBottom}Q${x} ${tierBottom + sag} ${x + half} ${tierBottom}`}
                         fill="none" stroke="rgba(241, 245, 249, 0.85)" strokeWidth={Math.max(2, width * 0.012)} strokeLinecap="round"/>);

        if (!decorated) continue;
        // guirlande dorée qui pend d'un bord à l'autre de l'étage
        const gy = tierBottom - tierH * 0.35;
        const gHalf = half * 0.72;
        parts.push(<path key={`g${i}`} d={`M${x - gHalf} ${gy - tierH * 0.12}Q${x} ${gy + tierH * 0.35} ${x + gHalf} ${gy - tierH * 0.05}`}
                         fill="none" stroke="#fbbf24" strokeWidth={Math.max(2, width * 0.01)} strokeLinecap="round" opacity="0.9"/>);
        // boules : quelques-unes par étage, au hasard mais toujours au même endroit
        const count = 2 + i;
        for (let k = 0; k < count; k++) {
            const n = noise(seed * 100 + i * 10 + k);
            const fx = (k + 0.5) / count - 0.5 + (n - 0.5) * 0.12;
            const bx = x + fx * half * 1.55;
            const by = tierBottom - tierH * (0.15 + noise(seed * 50 + i * 7 + k) * 0.3);
            const r = width * (0.022 + noise(seed + i + k * 3) * 0.012);
            const color = BAUBLES[Math.floor(noise(seed * 3 + i * 5 + k) * BAUBLES.length)]!;
            lights.push(
                <g key={`b${i}-${k}`} className="advent-bauble" style={{animationDelay: `${(noise(i * 13 + k) * 3).toFixed(2)}s`}}>
                    <circle cx={bx} cy={by} r={r * 2.2} fill={color} opacity="0.25" className="advent-bauble-glow"/>
                    <circle cx={bx} cy={by} r={r} fill={color}/>
                    <circle cx={bx - r * 0.35} cy={by - r * 0.35} r={r * 0.3} fill="white" opacity="0.7"/>
                </g>,
            );
        }
    }

    const trunkW = width * 0.1;
    return (
        <g>
            <rect x={x - trunkW / 2} y={base - trunkH - 4} width={trunkW} height={trunkH + 4} fill="#5b3a1e"/>
            {parts}
            {lights}
            {decorated && (
                <g className="advent-tree-star">
                    <circle cx={x} cy={top - 4} r={width * 0.09} fill="#fde68a" opacity="0.35"/>
                    <polygon points={starPoints(x, top - 4, width * 0.06)} fill="#facc15" stroke="#fef3c7" strokeWidth="2"/>
                </g>
            )}
        </g>
    );
}

// Étoile à cinq branches centrée en (x, y)
function starPoints(x: number, y: number, r: number) {
    return Array.from({length: 10}, (_, i) => {
        const radius = i % 2 === 0 ? r : r * 0.45;
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        return `${(x + radius * Math.cos(angle)).toFixed(1)},${(y + radius * Math.sin(angle)).toFixed(1)}`;
    }).join(" ");
}

// Un paquet cadeau posé au sol (x : milieu, y : le sol)
function Gift({x, y, w, h, box, ribbon}: { x: number; y: number; w: number; h: number; box: string; ribbon: string }) {
    const top = y - h;
    return (
        <g>
            <rect x={x - w / 2} y={top} width={w} height={h} rx="3" fill={box}/>
            <rect x={x - w / 2} y={top} width={w} height={h * 0.22} fill="rgba(255,255,255,0.12)"/>
            <rect x={x - w * 0.07} y={top} width={w * 0.14} height={h} fill={ribbon}/>
            <path d={`M${x} ${top}c-${w * 0.25} -${h * 0.35} -${w * 0.42} -${h * 0.05} 0 0c${w * 0.25} -${h * 0.35} ${w * 0.42} -${h * 0.05} 0 0`}
                  fill="none" stroke={ribbon} strokeWidth={Math.max(3, w * 0.06)}/>
        </g>
    );
}

const GROUND = 820;

export default function AdventScenery() {
    const layout = LAYOUTS[usePortrait() ? "portrait" : "wide"];
    const stars = Array.from({length: 90}, (_, i) => ({
        x: noise(i + 1) * 1600, y: noise(i + 500) * 560, r: 0.6 + noise(i + 900) * 1.6, delay: noise(i + 1300) * 4,
    }));
    const lights = Array.from({length: 26}, (_, i) => i);

    return (
        <div className="advent-scenery" aria-hidden>
            <svg className="advent-landscape" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
                <defs>
                    <linearGradient id="advent-sky" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#040b1f"/>
                        <stop offset="0.55" stopColor="#0d2350"/>
                        <stop offset="1" stopColor="#24467e"/>
                    </linearGradient>
                    <radialGradient id="advent-moon-glow">
                        <stop offset="0" stopColor="#fef9c3" stopOpacity="0.45"/>
                        <stop offset="1" stopColor="#fef9c3" stopOpacity="0"/>
                    </radialGradient>
                    <linearGradient id="advent-snow" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#f8fafc"/>
                        <stop offset="1" stopColor="#c7d6ec"/>
                    </linearGradient>
                </defs>

                <rect width="1600" height="900" fill="url(#advent-sky)"/>
                {stars.map((s, i) => (
                    <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="white" className="advent-star" style={{animationDelay: `${s.delay.toFixed(2)}s`}}/>
                ))}
                {layout.moon && <g transform={`translate(${layout.moon.x} ${layout.moon.y})`}>
                    <circle r="120" fill="url(#advent-moon-glow)"/>
                    <circle r="46" fill="#fef9c3"/>
                    <circle cx="-18" cy="-12" r="8" fill="#fde68a" opacity="0.6"/>
                    <circle cx="15" cy="18" r="5" fill="#fde68a" opacity="0.6"/>
                </g>}

                {/* collines enneigées au loin, avec des petits sapins */}
                <path d="M0 700Q260 610 520 680T1040 660T1600 640V900H0Z" fill="#9fb4d6"/>
                {[110, 190, 420, 610, 980, 1120, 1450, 1530].map((x, i) => (
                    <Fir key={x} x={x} base={690 - noise(i + 70) * 30} height={70 + noise(i + 40) * 40} width={44 + noise(i + 20) * 20} tiers={3}/>
                ))}
                <path d="M0 760Q400 700 800 750T1600 730V900H0Z" fill="url(#advent-snow)"/>

                {/* les deux grands sapins décorés, et leurs cadeaux */}
                <Fir x={layout.bigTree.x} base={GROUND} height={layout.bigTree.h} width={layout.bigTree.w} tiers={6} decorated seed={3}/>
                <Fir x={layout.smallTree.x} base={GROUND} height={layout.smallTree.h} width={layout.smallTree.w} tiers={5} decorated seed={7}/>
                {layout.gifts.map(([x, box, ribbon, w, h], i) => (
                    <Gift key={i} x={x} y={GROUND + 6 + (i % 3) * 2} w={w} h={h} box={box} ribbon={ribbon}/>
                ))}

                {/* sol enneigé devant */}
                <path d="M0 815Q300 790 600 812T1200 805T1600 815V900H0Z" fill="#f1f5f9"/>
            </svg>

            {/* guirlande de lumières en haut de l'écran */}
            <div className="advent-garland">
                {lights.map(i => (
                    <span key={i} className={`advent-light c${i % 5}`} style={{animationDelay: `${(noise(i + 7) * 2).toFixed(2)}s`}}/>
                ))}
            </div>

            {/* boules suspendues dans les coins */}
            <span className="advent-hanging left one"/>
            <span className="advent-hanging left two"/>
            <span className="advent-hanging right one"/>
            <span className="advent-hanging right two"/>
        </div>
    );
}

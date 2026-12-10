/**
 * Décor d'hiver, fixé derrière toute la page (passe de saison, niveaux d'hiver) : ciel de nuit, aurore, montagnes
 * enneigées et flocons qui tombent. Purement décoratif ; immobile si le joueur a demandé moins d'animations.
 * Sur la carte des niveaux d'hiver, chaque monde (`world`, 1 à 10) a son propre paysage : couleurs du ciel et de
 * l'aurore (classe world-N, voir WinterBackdrop.scss) et relief dessiné ci-dessous (forêt, lac, grotte, glacier…).
 */

import "./WinterBackdrop.scss";
import type {CSSProperties, ReactNode} from "react";

// Flocons du décor : position, taille, vitesse et départ variés (toujours les mêmes d'une visite à l'autre)
const SNOWFLAKES: CSSProperties[] = Array.from({length: 40}, (_, i) => ({
    "--x": `${(i * 37) % 100}%`,
    "--size": `${0.15 + ((i * 7) % 4) * 0.08}rem`,
    "--duration": `${9 + ((i * 13) % 9)}s`,
    "--delay": `${-i * 0.7}s`,
}) as CSSProperties);

// Sapin enneigé posé au sol en (x, y), de hauteur h
function pine(x: number, y: number, h: number): string {
    const w = h * 0.42;
    return `M${x} ${y - h} L${x - w * 0.55} ${y - h * 0.55} L${x - w * 0.3} ${y - h * 0.55} L${x - w} ${y - h * 0.05} L${x + w} ${y - h * 0.05} L${x + w * 0.3} ${y - h * 0.55} L${x + w * 0.55} ${y - h * 0.55} Z`;
}

const FOREST_FAR = Array.from({length: 26}, (_, i) => pine(i * 58 + 12, 262 + (i % 3) * 6, 70 + ((i * 17) % 4) * 14)).join(" ");
const FOREST_NEAR = Array.from({length: 14}, (_, i) => pine(i * 110 + 40, 322, 120 + ((i * 29) % 5) * 22)).join(" ");

// Relief des montagnes d'origine (passe de saison, monde 1)
const MOUNTAINS = (
    <>
        <path className="far" d="M0 240 L140 150 L250 205 L390 95 L520 190 L650 120 L800 210 L930 110 L1080 195 L1220 125 L1340 180 L1440 140 L1440 320 L0 320 Z"/>
        <path className="snow" d="M390 95 L350 128 L372 124 L390 140 L410 122 L432 126 Z M930 110 L892 140 L915 136 L932 150 L950 134 L970 138 Z M650 120 L622 142 L640 140 L652 152 L666 140 L680 142 Z"/>
        <path className="near" d="M0 280 L180 210 L320 260 L470 190 L640 265 L820 200 L990 270 L1160 215 L1320 260 L1440 230 L1440 320 L0 320 Z"/>
    </>
);

// Paysage du bas de l'écran, monde par monde (viewBox 1440 × 320)
const SCENERY: Record<number, ReactNode> = {
    1: MOUNTAINS,
    // Forêt enneigée : collines et deux rangs de sapins
    2: (
        <>
            <path className="far" d="M0 230 Q240 170 480 220 T960 210 T1440 200 L1440 320 L0 320 Z"/>
            <path className="trees-far" d={FOREST_FAR}/>
            <path className="near" d="M0 290 Q360 250 720 285 T1440 275 L1440 320 L0 320 Z"/>
            <path className="trees-near" d={FOREST_NEAR}/>
        </>
    ),
    // Lac gelé : montagnes au loin, reflétées dans la glace lisse
    3: (
        <>
            <path className="far" d="M0 200 L160 130 L300 185 L470 90 L640 175 L820 110 L1000 180 L1180 100 L1330 165 L1440 135 L1440 210 L0 210 Z"/>
            <path className="snow" d="M470 90 L440 114 L458 112 L472 124 L488 112 L504 116 Z M1180 100 L1150 122 L1168 120 L1182 132 L1198 120 L1214 124 Z"/>
            <path className="ice" d="M0 210 L1440 210 L1440 320 L0 320 Z"/>
            <path className="reflection" d="M0 210 L160 260 L300 225 L470 300 L640 235 L820 285 L1000 230 L1180 295 L1330 245 L1440 270 L1440 210 Z"/>
            <path className="glint" d="M120 240 L420 240 M600 262 L980 262 M1100 290 L1380 290 M260 300 L560 300"/>
        </>
    ),
    // Col venteux : pics déchiquetés, rafales qui traversent
    4: (
        <>
            <path className="far" d="M0 200 L90 120 L130 160 L200 60 L250 140 L310 100 L400 190 L520 80 L560 130 L620 40 L700 150 L800 110 L880 190 L990 70 L1040 120 L1110 30 L1200 160 L1290 90 L1360 150 L1440 100 L1440 320 L0 320 Z"/>
            <path className="snow" d="M200 60 L178 92 L196 86 L206 100 L218 84 L230 92 Z M620 40 L596 76 L614 70 L626 86 L640 70 L652 78 Z M1110 30 L1084 70 L1104 62 L1116 80 L1130 62 L1142 70 Z"/>
            <path className="near" d="M0 300 L120 230 L220 270 L360 200 L480 280 L600 240 L760 290 L900 220 L1040 285 L1200 235 L1320 280 L1440 250 L1440 320 L0 320 Z"/>
        </>
    ),
    // Banquise : mer sombre, plaques de glace qui dérivent
    5: (
        <>
            <path className="sea" d="M0 200 L1440 200 L1440 320 L0 320 Z"/>
            <path className="floe" d="M40 214 L260 208 L300 222 L60 228 Z M420 236 L700 230 L740 250 L380 254 Z M880 212 L1080 206 L1120 220 L900 226 Z M1180 244 L1420 238 L1440 260 L1160 262 Z M120 274 L520 268 L560 292 L80 296 Z M760 282 L1200 276 L1240 300 L720 304 Z"/>
            <path className="floe-edge" d="M60 228 L300 222 L300 228 L62 234 Z M380 254 L740 250 L740 257 L382 260 Z M900 226 L1120 220 L1120 226 L902 232 Z M80 296 L560 292 L560 300 L82 304 Z M720 304 L1240 300 L1240 308 L722 312 Z"/>
        </>
    ),
    // Grotte de glace : parois et cristaux au sol (les stalactites pendent du haut, voir CAVE_TOP)
    6: (
        <>
            <path className="far" d="M0 320 L0 120 Q80 200 140 260 L220 230 L260 270 L1180 270 L1220 230 L1300 260 Q1360 200 1440 120 L1440 320 Z"/>
            <path className="crystal" d="M300 270 L330 170 L360 270 Z M350 270 L372 205 L392 270 Z M1040 270 L1075 150 L1110 270 Z M1095 270 L1118 210 L1140 270 Z M660 270 L690 220 L718 270 Z"/>
            <path className="near" d="M0 320 L0 280 L1440 280 L1440 320 Z"/>
        </>
    ),
    // Blizzard : reliefs à peine visibles dans le brouillard
    7: (
        <>
            <path className="far" d="M0 230 L200 170 L380 220 L560 150 L760 215 L960 160 L1160 225 L1340 175 L1440 200 L1440 320 L0 320 Z"/>
            <path className="near" d="M0 285 Q360 245 720 280 T1440 270 L1440 320 L0 320 Z"/>
        </>
    ),
    // Glacier : grand mur de glace bleue, crevasses
    8: (
        <>
            <path className="far" d="M0 130 L120 110 L240 140 L380 100 L520 135 L700 95 L860 130 L1020 105 L1180 140 L1320 110 L1440 125 L1440 320 L0 320 Z"/>
            <path className="crevasse" d="M180 125 L195 200 L175 260 M420 112 L440 190 L425 250 L445 300 M700 100 L690 180 L712 240 M980 115 L1000 200 L985 270 M1260 120 L1245 190 L1265 250"/>
            <path className="snow" d="M0 130 L120 110 L240 140 L380 100 L520 135 L700 95 L860 130 L1020 105 L1180 140 L1320 110 L1440 125 L1440 140 L1320 125 L1180 155 L1020 120 L860 145 L700 110 L520 150 L380 115 L240 155 L120 125 L0 145 Z"/>
            <path className="near" d="M0 300 Q360 270 720 295 T1440 290 L1440 320 L0 320 Z"/>
        </>
    ),
    // Aurores : plaine de neige toute plate sous le ciel
    9: (
        <>
            <path className="far" d="M0 260 L220 235 L420 255 L640 225 L880 250 L1100 230 L1300 250 L1440 240 L1440 320 L0 320 Z"/>
            <path className="trees-near" d={Array.from({length: 6}, (_, i) => pine(i * 260 + 90 + (i % 2) * 40, 300, 60 + (i % 3) * 18)).join(" ")}/>
            <path className="near" d="M0 295 L1440 288 L1440 320 L0 320 Z"/>
        </>
    ),
    // Sommet gelé : un seul grand pic dans le soleil levant
    10: (
        <>
            <path className="far" d="M0 250 L180 200 L340 240 L500 170 L620 210 L720 30 L820 200 L940 160 L1100 235 L1260 190 L1440 230 L1440 320 L0 320 Z"/>
            <path className="snow" d="M720 30 L660 120 L690 108 L712 132 L736 104 L760 118 L782 110 Z"/>
            <path className="near" d="M0 290 L240 255 L480 285 L720 250 L960 285 L1200 255 L1440 280 L1440 320 L0 320 Z"/>
        </>
    ),
};

// Grotte de glace : stalactites qui pendent du haut de l'écran
const CAVE_TOP = (
    <svg className="bp-cave-top" viewBox="0 0 1440 160" preserveAspectRatio="none">
        <path d="M0 0 L1440 0 L1440 40 L1400 60 L1370 130 L1345 55 L1290 70 L1260 150 L1235 62 L1160 50 L1130 100 L1100 45 L1010 58 L980 140 L955 55 L880 40 L850 90 L820 42 L730 55 L700 120 L675 50 L600 40 L570 110 L540 45 L460 58 L430 150 L405 60 L330 45 L300 95 L270 40 L190 55 L160 135 L135 52 L60 45 L30 90 L0 60 Z"/>
    </svg>
);

// Décor d'hiver derrière toute la page : ciel, aurore, paysage et flocons ; `world` : le paysage d'un monde des niveaux
export default function WinterBackdrop({world}: { world?: number }) {
    const scene = world && SCENERY[world] ? world : 1;
    return (
        <div className={`bp-backdrop ${world ? `world-${scene}` : ""}`} aria-hidden>
            {/* key : changer de monde fait apparaître le nouveau décor en fondu */}
            <div className="bp-scene" key={scene}>
                <div className="bp-stars"/>
                <div className="bp-aurora"/>
                {scene === 6 && CAVE_TOP}
                <svg className="bp-mountains" viewBox="0 0 1440 320" preserveAspectRatio="none">{SCENERY[scene]}</svg>
                <div className="bp-fog"/>
            </div>
            <div className="bp-snow">{SNOWFLAKES.map((flake, i) => <i key={i} style={flake}/>)}</div>
        </div>
    );
}

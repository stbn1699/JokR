/**
 * Décor d'hiver, fixé derrière toute la page (passe de saison, niveaux d'hiver) : ciel de nuit, aurore, montagnes
 * enneigées et flocons qui tombent. Purement décoratif ; immobile si le joueur a demandé moins d'animations.
 */

import "./WinterBackdrop.scss";
import type {CSSProperties} from "react";

// Flocons du décor : position, taille, vitesse et départ variés (toujours les mêmes d'une visite à l'autre)
const SNOWFLAKES: CSSProperties[] = Array.from({length: 40}, (_, i) => ({
    "--x": `${(i * 37) % 100}%`,
    "--size": `${0.15 + ((i * 7) % 4) * 0.08}rem`,
    "--duration": `${9 + ((i * 13) % 9)}s`,
    "--delay": `${-i * 0.7}s`,
}) as CSSProperties);

// Décor d'hiver derrière toute la page : ciel de nuit, aurore, montagnes enneigées et flocons
export default function WinterBackdrop() {
    return (
        <div className="bp-backdrop" aria-hidden>
            <div className="bp-aurora"/>
            <svg className="bp-mountains" viewBox="0 0 1440 320" preserveAspectRatio="none">
                <path className="far" d="M0 240 L140 150 L250 205 L390 95 L520 190 L650 120 L800 210 L930 110 L1080 195 L1220 125 L1340 180 L1440 140 L1440 320 L0 320 Z"/>
                <path className="snow" d="M390 95 L350 128 L372 124 L390 140 L410 122 L432 126 Z M930 110 L892 140 L915 136 L932 150 L950 134 L970 138 Z M650 120 L622 142 L640 140 L652 152 L666 140 L680 142 Z"/>
                <path className="near" d="M0 280 L180 210 L320 260 L470 190 L640 265 L820 200 L990 270 L1160 215 L1320 260 L1440 230 L1440 320 L0 320 Z"/>
            </svg>
            <div className="bp-snow">{SNOWFLAKES.map((flake, i) => <i key={i} style={flake}/>)}</div>
        </div>
    );
}


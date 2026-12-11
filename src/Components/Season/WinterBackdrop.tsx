/**
 * Décor d'hiver, fixé derrière toute la page (passe de saison, niveaux d'hiver) : la photo choisie par le joueur
 * parmi celles du décor (src/Components/Levels/photos.ts), avec son crédit et ses flèches en bas à gauche.
 * Par-dessus, des flocons qui tombent (rythme par monde dans WinterBackdrop.scss), arrêtés si le joueur a demandé
 * moins d'animations.
 * Sans monde : la nuit d'hiver du passe de saison ; sur la carte des niveaux d'hiver, le décor du monde 1 à 10.
 */

import "./WinterBackdrop.scss";
import type {CSSProperties} from "react";
import {PhotoCredit, PhotoLayer} from "../Levels/PhotoBackdrop.tsx";
import {usePhoto} from "../Levels/usePhoto.ts";

// noms des décors (photos.ts, sous "hiver/…") : 0 pour le passe de saison, puis un par monde
const FILES = ["00-nuit", "01-premiers-flocons", "02-foret-enneigee", "03-lac-gele", "04-col-venteux", "05-banquise", "06-grotte-de-glace",
    "07-blizzard", "08-glacier", "09-aurores", "10-sommet-gele"];

// Flocons du décor : position, taille, vitesse et départ variés (toujours les mêmes d'une visite à l'autre)
const SNOWFLAKES: CSSProperties[] = Array.from({length: 40}, (_, i) => ({
    "--x": `${(i * 37) % 100}%`,
    "--size": `${0.15 + ((i * 7) % 4) * 0.08}rem`,
    "--duration": `${9 + ((i * 13) % 9)}s`,
    "--delay": `${-i * 0.7}s`,
}) as CSSProperties);

export default function WinterBackdrop({world}: { world?: number }) {
    const scene = !world ? 0 : FILES[world] ? world : 1;
    // photo du décor (src/Components/Levels/photos.ts), au choix du joueur
    const choice = usePhoto(`hiver/${FILES[scene]}`);
    return <>
        {choice && <PhotoCredit choice={choice}/>}
        <div className={`bp-backdrop ${scene ? `world-${scene}` : ""}`} aria-hidden>
            {/* key : changer de monde fait apparaître le nouveau décor en fondu */}
            <div className="bp-scene" key={scene}>
                {choice && <PhotoLayer photo={choice.photo}/>}
            </div>
            <div className="bp-snow">{SNOWFLAKES.map((flake, i) => <i key={i} style={flake}/>)}</div>
        </div>
    </>;
}

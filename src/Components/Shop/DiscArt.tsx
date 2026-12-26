/**
 * Jetons du quatre en ligne dans la boutique et Personnaliser : la vignette (un jaune et un rouge), et l'aperçu, une
 * petite grille où quelques jetons tombent, avec le vrai plateau et ses sons.
 */

import {useEffect, useId, useRef, useState} from "react";
import {FaArrowDown} from "react-icons/fa";
import {quatrePlay, quatreStart, type QuatreState} from "../../../backend/src/utils/quatreEnLigne.ts";
import type {DiscMaterial} from "../../Services/discStyles.ts";
import {Disc, DiscDefs} from "../Multi/Disc.tsx";
import QuatreBoard from "../Multi/Quatre.tsx";

export function DiscThumb({material}: { material: DiscMaterial }) {
    const id = useId();
    return (
        <span className="shop-art-fill shop-disc-thumb">
            <svg viewBox="0 0 210 100" aria-hidden>
                <defs><DiscDefs id={id} materials={[material, material]}/></defs>
                <g transform="translate(50 50)"><Disc seat={0} id={id} material={material}/></g>
                <g transform="translate(160 50)"><Disc seat={1} id={id} material={material}/></g>
            </svg>
        </span>
    );
}

// Une fin de partie sur une petite grille : les colonnes jouées, jusqu'à quatre jaunes alignés
const COLS = 4, ROWS = 4;
const OPENING: QuatreState = {
    ...quatreStart(0), cols: COLS, rows: ROWS,
    cells: Array.from({length: COLS * ROWS}, (_, i) => i === 12 || i === 13 ? 0 : i === 8 ? 1 : null),
};
const MOVES = [2, 1, 3];
const STEP_MS = 1100, END_MS = 3000;

export function DiscPreview({id}: { id: string }) {
    const [state, setState] = useState(OPENING);
    const [playing, setPlaying] = useState(false);
    const timers = useRef<number[]>([]);
    useEffect(() => {
        const running = timers.current;
        return () => running.forEach(t => window.clearTimeout(t));
    }, []);

    const play = () => {
        setPlaying(true);
        // un essai déjà fait : la grille se vide d'abord, avec son bruit
        const start = state === OPENING ? 0 : 1000;
        setState(OPENING);
        MOVES.forEach((col, i) => timers.current.push(window.setTimeout(() => setState(s => quatrePlay(s, s.turn, col) ?? s), start + i * STEP_MS)));
        timers.current.push(window.setTimeout(() => setPlaying(false), start + (MOVES.length - 1) * STEP_MS + END_MS));
    };

    return (
        <div className="shop-disc-preview">
            <QuatreBoard state={state} discs={[id, id]} you={0}/>
            <button type="button" className="shop-button use" data-sound="off" onClick={play} disabled={playing}><FaArrowDown aria-hidden/> Essayer</button>
        </div>
    );
}

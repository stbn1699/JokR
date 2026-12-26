/**
 * Signes du morpion dans la boutique et Personnaliser : la vignette (une croix et un rond), et l'aperçu, une petite
 * grille où ils se tracent avec leurs sons, comme en partie.
 */

import {useEffect, useRef, useState} from "react";
import {FaPencilAlt} from "react-icons/fa";
import {loadIceSamples} from "../../Services/iceSamples.ts";
import type {MarkMaterial} from "../../Services/markStyles.ts";
import {loadPencilSamples} from "../../Services/pencilSamples.ts";
import {sound} from "../../Services/sound.ts";
import {Mark, Strike} from "../Multi/Mark.tsx";

export function MarkThumb({material}: { material: MarkMaterial }) {
    return (
        <span className="shop-art-fill shop-mark-thumb">
            <Mark seat={0} material={material}/>
            <Mark seat={1} material={material} tilt={2}/>
        </span>
    );
}

// Une fin de partie : une croix, un rond, la croix gagnante, puis le trait (cases, et départs en ms)
const BOARD: (0 | 1 | null)[] = [0, 1, null, null, 0, 1, null, null, 0];
const DRAWN: Record<number, number> = {4: 0, 5: 900, 8: 1800};
const STRIKE_AT = 2500, END_MS = 3100;

export function MarkPreview({material}: { material: MarkMaterial }) {
    // numéro de l'essai : les signes se retracent à chaque nouvel essai (0 : tout est déjà tracé)
    const [take, setTake] = useState(0);
    const [playing, setPlaying] = useState(false);
    const timers = useRef<number[]>([]);
    useEffect(() => {
        if (material === "ice") loadIceSamples();
        else loadPencilSamples();
        const running = timers.current;
        return () => running.forEach(t => window.clearTimeout(t));
    }, [material]);

    const ice = material === "ice";
    const play = () => {
        setTake(t => t + 1);
        setPlaying(true);
        const later = (ms: number, run: () => void) => timers.current.push(window.setTimeout(run, ms));
        for (const [cell, at] of Object.entries(DRAWN)) {
            const cross = BOARD[Number(cell)] === 0;
            later(at, () => sound.game(ice ? cross ? "iceCross" : "iceCircle" : cross ? "cross" : "circle"));
        }
        later(STRIKE_AT, () => sound.game(ice ? "iceStrike" : "strike"));
        later(END_MS, () => setPlaying(false));
    };

    return (
        <div className="shop-mark-preview">
            <div className="shop-mark-board" key={take} role="img" aria-label="Grille de morpion d'exemple">
                {BOARD.map((seat, i) => (
                    <span key={i}>{seat !== null && <Mark seat={seat} material={material} tilt={i} drawAt={take > 0 ? DRAWN[i] : undefined}/>}</span>
                ))}
                {take > 0 && <Strike line={[0, 4, 8]} size={3} material={material} drawAt={STRIKE_AT}/>}
            </div>
            <button type="button" className="shop-button use" data-sound="off" onClick={play} disabled={playing}><FaPencilAlt aria-hidden/> Essayer</button>
        </div>
    );
}

import {useEffect, useRef, useState} from "react";
import {loadPencilSamples} from "../../Services/pencilSamples.ts";
import {loadIceSamples} from "../../Services/iceSamples.ts";
import type {MarkMaterial} from "../../Services/markStyles.ts";
import {sound} from "../../Services/sound.ts";

/**
 * Le crayon du morpion et du morpion ultime : les traits de chaque signe et leurs durées (ms), partagés par le dessin
 * (Morpion.tsx) et par les sons (soundKits.ts), pour que le grattement suive la mine.
 * Les signes de glace (boutique) suivent les mêmes durées, avec leur dessin (Mark.tsx) et leurs sons.
 */
export type Stroke = { d: string; at: number; ms: number };

// tracés à main levée, dans un carré de 100
export const STROKES: Record<0 | 1, Stroke[]> = {
    0: [
        {d: "M21 23 C37 38 61 63 79 78", at: 0, ms: 170},
        {d: "M78 21 C63 36 38 62 22 79", at: 270, ms: 170},
    ],
    1: [{d: "M57 21 C36 17 20 32 20 51 C20 70 35 81 51 80 C69 79 81 66 80 48 C79 31 66 20 47 22", at: 0, ms: 440}],
};
export const STRIKE_MS = 240;
export const RUB_MS = 420;

export const markMs = (seat: 0 | 1) => Math.max(...STROKES[seat].map(s => s.at + s.ms));

// Ce qu'un coup fait dessiner : le signe, puis le grand signe de la petite grille gagnée, puis le trait sur l'alignement
export type Drawing = { seat: 0 | 1; owner?: 0 | 1 | null; line?: boolean; rub?: boolean };

/** Départ (ms) de chaque étape d'un coup, et fin du tout. */
export function drawingTimes({seat, owner = null, line = false, rub = false}: Drawing) {
    let end = markMs(seat);
    const rubAt = end + 60;
    if (rub) end = rubAt + RUB_MS;
    const ownerAt = end + 140;
    if (owner !== null) end = ownerAt + markMs(owner);
    const strikeAt = end + 180;
    if (line) end = strikeAt + STRIKE_MS;
    return {rubAt, ownerAt, strikeAt, end};
}

// au-delà, tout est dessiné : revenir voir une grille ne redessine rien
const FRESH_MS = 2600;

const PENCILS: [MarkMaterial, MarkMaterial] = ["pencil", "pencil"];

/** État d'avant le dernier coup, tant qu'il se dessine (null : rien à animer). `count` : ce qui augmente de 1 à chaque coup. */
export function useBeforeMove<S>(state: S, count: (s: S) => number, off: boolean): S | null {
    const [seen, setSeen] = useState<{ state: S; before: S | null }>({state, before: null});
    if (count(seen.state) !== count(state)) {
        // coup manqué (onglet caché, connexion coupée) ou nouvelle partie : la grille telle qu'elle est
        setSeen({state, before: !off && count(state) === count(seen.state) + 1 ? seen.state : null});
    }
    const {before} = seen;
    useEffect(() => {
        if (before === null) return;
        const t = window.setTimeout(() => setSeen(s => s.before === before ? {...s, before: null} : s), FRESH_MS);
        return () => window.clearTimeout(t);
    }, [before]);
    return before;
}

/**
 * Sons du coup qui se dessine, et fin de partie : `onSettled` est appelé une fois le dernier trait vu (tout de suite si
 * la partie a été interrompue). `move` change à chaque coup (null : rien à dessiner).
 */
export function usePencil(move: object | null, drawing: Drawing | null, {winner, over, you, onSettled, materials = PENCILS}: {
    winner: 0 | 1 | null; over: boolean; you: number; onSettled?: () => void; materials?: [MarkMaterial, MarkMaterial];
}) {
    const times = drawing && drawingTimes(drawing);
    useEffect(loadPencilSamples, []);
    const ice = materials.includes("ice");
    useEffect(() => {
        if (ice) loadIceSamples();
    }, [ice]);
    useEffect(() => {
        if (!move || !drawing || !times) return;
        const mark = (seat: 0 | 1, big: number) => materials[seat] === "ice" ? sound.game(seat === 0 ? "iceCross" : "iceCircle") : sound.game(seat === 0 ? "cross" : "circle", big);
        const timers: number[] = [];
        const later = (ms: number, play: () => void) => timers.push(window.setTimeout(play, ms));
        mark(drawing.seat, 0);
        const owner = drawing.owner ?? null;
        if (drawing.rub) later(times.rubAt, () => sound.game(materials[drawing.seat] === "ice" ? "iceMelt" : "rub"));
        if (owner !== null) later(times.ownerAt, () => mark(owner, 1));
        if (drawing.line) later(times.strikeAt, () => sound.game(materials[winner ?? drawing.seat] === "ice" ? "iceStrike" : "strike"));
        if (winner !== null) later(times.end + 200, () => you < 0 || you === winner ? sound.play("victory") : sound.game("lose"));
        return () => timers.forEach(t => window.clearTimeout(t));
        // eslint-disable-next-line react-hooks/exhaustive-deps -- un coup ne sonne qu'une fois
    }, [move]);

    const settled = useRef(onSettled);
    useEffect(() => {
        settled.current = onSettled;
    }, [onSettled]);
    const waiting = onSettled !== undefined;
    useEffect(() => {
        if (!waiting) return;
        const timer = window.setTimeout(() => settled.current?.(), over && times ? times.end + 1500 : 0);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- compté depuis la fin de la partie
    }, [waiting]);
    return times;
}

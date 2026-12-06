/**
 * Styles du billard dans la boutique : vignettes et aperçus, dessinés comme pendant une partie (billardDraw.ts).
 * Chaque aperçu montre le style avec le reste de mes styles : un tapis avec mes billes, des billes sur mon tapis…
 */

import {useCallback, useEffect, useRef} from "react";
import {billardStart, FOOT_SPOT} from "../../../backend/src/utils/billard.ts";
import {BALL_R, type Pos, TABLE_H, TABLE_W} from "../../../backend/src/utils/billardPhysics.ts";
import {useMyStyles} from "../../Services/gameStyles.ts";
import {type PoolBalls, poolBalls, type PoolCue, type PoolTable, poolTable} from "../../Services/poolStyles.ts";
import {IDENTITY, roll} from "../Multi/billardBalls.ts";
import {drawBall, drawCue, drawShadow, drawTable, VIEW_H, VIEW_W} from "../Multi/billardDraw.ts";

type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

// Un canvas à la taille affichée (et à la résolution de l'écran), redessiné quand elle change
function PoolCanvas({draw, className}: { draw: Draw; className: string }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const paint = () => {
            const ratio = window.devicePixelRatio || 1;
            const width = Math.round(el.clientWidth * ratio), height = Math.round(el.clientHeight * ratio);
            if (!width || !height) return;
            el.width = width;
            el.height = height;
            const ctx = el.getContext("2d")!;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, width, height);
            draw(ctx, width, height);
        };
        const observer = new ResizeObserver(paint);
        observer.observe(el);
        paint();
        return () => observer.disconnect();
    }, [draw]);
    return <canvas ref={ref} className={className} aria-hidden/>;
}

// Cadre la table : le point (cx, cy) au centre, `wide` unités de table sur la largeur ; rend les pixels par unité
function frame(ctx: CanvasRenderingContext2D, width: number, height: number, cx: number, cy: number, wide: number) {
    const scale = width / wide;
    ctx.setTransform(scale, 0, 0, scale, width / 2 - cx * scale, height / 2 - cy * scale);
    return scale;
}

// les billes au départ d'une partie
const RACK = billardStart(0, () => 0).balls;

function drawBalls(ctx: CanvasRenderingContext2D, balls: (Pos | null)[], scale: number, set: PoolBalls, turn = IDENTITY) {
    balls.forEach(p => p && drawShadow(ctx, p));
    balls.forEach((p, b) => p && drawBall(ctx, b, p, turn, scale, 0, set));
}

// La table entière, les billes en place pour la casse
function tableScene(table: PoolTable, set: PoolBalls): Draw {
    return (ctx, width, height) => {
        const wide = Math.max(VIEW_W, VIEW_H * width / height) * 1.04;
        const scale = frame(ctx, width, height, TABLE_W / 2, TABLE_H / 2, wide);
        drawTable(ctx, true, table);
        drawBalls(ctx, RACK, scale, set);
    };
}

// Quelques billes de près, sur le tapis
function ballsScene(table: PoolTable, set: PoolBalls, close: boolean): Draw {
    return (ctx, width, height) => {
        if (close) {
            const scale = frame(ctx, width, height, TABLE_W / 2, TABLE_H / 2, 9 * BALL_R * Math.max(1, width / height));
            drawTable(ctx, false, table);
            const turn = roll(roll(IDENTITY, 1.2, 0), 0, -0.8);
            drawBalls(ctx, [null, {x: TABLE_W / 2 - 2.3 * BALL_R, y: TABLE_H / 2 + 0.6 * BALL_R}, null, null, null, null, null, null,
                {x: TABLE_W / 2, y: TABLE_H / 2 - 1.2 * BALL_R}, null, null, {x: TABLE_W / 2 + 2.3 * BALL_R, y: TABLE_H / 2 + 0.6 * BALL_R}], scale, set, turn);
            return;
        }
        // le triangle de près, la blanche devant
        const scale = frame(ctx, width, height, FOOT_SPOT.x + 2, FOOT_SPOT.y, Math.max(70, 36 * width / height));
        drawTable(ctx, false, table);
        drawBalls(ctx, RACK.map((p, b) => b === 0 ? {x: FOOT_SPOT.x - 24, y: FOOT_SPOT.y + 3} : p), scale, set);
    };
}

// La queue, épaissie pour qu'on voie ses couleurs : seul le talon (vignette), ou en entier face à la blanche
function cueScene(table: PoolTable, set: PoolBalls, cue: PoolCue, whole: boolean): Draw {
    return (ctx, width, height) => {
        const scale = frame(ctx, width, height, TABLE_W / 2, TABLE_H / 2, whole ? 150 : 60);
        drawTable(ctx, false, table);
        if (whole) {
            const ball = {x: TABLE_W / 2 + 62, y: TABLE_H / 2};
            drawBalls(ctx, [ball], scale, set);
            ctx.save();
            ctx.translate(ball.x, ball.y);
            ctx.scale(1, 3.4);
            drawCue(ctx, {at: {x: 0, y: 0}, angle: 0, dist: BALL_R + 2, alpha: 1, side: 0}, cue);
            ctx.restore();
            return;
        }
        // en travers de la vignette : le talon au centre
        ctx.save();
        ctx.translate(TABLE_W / 2, TABLE_H / 2);
        ctx.rotate(-0.55);
        ctx.scale(1, 3);
        drawCue(ctx, {at: {x: 92, y: 0}, angle: 0, dist: 0, alpha: 1, side: 0}, cue);
        ctx.restore();
    };
}

// mes styles du billard (pour montrer un style avec les autres)
function useMine() {
    const mine = useMyStyles();
    return {table: poolTable(mine["pool-table"]), balls: poolBalls(mine["pool-balls"])};
}

export function PoolTableArt({table, preview = false}: { table: PoolTable; preview?: boolean }) {
    const {balls} = useMine();
    const draw = useCallback<Draw>((ctx, w, h) => tableScene(table, balls)(ctx, w, h), [table, balls]);
    return <PoolCanvas draw={draw} className={preview ? "shop-pool-preview" : "shop-art-fill shop-pool-thumb"}/>;
}

export function PoolBallsArt({set, preview = false}: { set: PoolBalls; preview?: boolean }) {
    const {table} = useMine();
    const draw = useCallback<Draw>((ctx, w, h) => ballsScene(table, set, !preview)(ctx, w, h), [table, set, preview]);
    return <PoolCanvas draw={draw} className={preview ? "shop-pool-preview" : "shop-art-fill shop-pool-thumb"}/>;
}

export function PoolCueArt({cue, preview = false}: { cue: PoolCue; preview?: boolean }) {
    const {table, balls} = useMine();
    const draw = useCallback<Draw>((ctx, w, h) => cueScene(table, balls, cue, preview)(ctx, w, h), [table, balls, cue, preview]);
    return <PoolCanvas draw={draw} className={preview ? "shop-pool-preview" : "shop-art-fill shop-pool-thumb"}/>;
}

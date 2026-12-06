import {FOOT_SPOT, KITCHEN_X} from "../../../backend/src/utils/billard.ts";
import {BALL_R, POCKETS, type Pos, TABLE_H, TABLE_W} from "../../../backend/src/utils/billardPhysics.ts";
import type {PoolBalls, PoolCue, PoolTable} from "../../Services/poolStyles.ts";
import {ballSprite, type Orientation} from "./billardBalls.ts";

/*
 * Dessin du billard dans un canvas, en unités de table : la table (cadre, tapis, poches), les billes et leur ombre,
 * la queue. Les couleurs viennent des styles de la boutique (Services/poolStyles.ts). Utilisé par la partie
 * (Billard.tsx) et par les aperçus de la boutique.
 */

// cadre autour du tapis, et taille de la table entière
export const RAIL = 9;
export const VIEW_W = TABLE_W + 2 * RAIL;
export const VIEW_H = TABLE_H + 2 * RAIL;

// Repère de la table dans un canvas de `scale` pixels par unité (debout : x de la table vers le bas, y vers la gauche)
export function tableTransform(ctx: CanvasRenderingContext2D, scale: number, vertical: boolean, left = 0, top = 0) {
    if (vertical) ctx.setTransform(0, scale, -scale, 0, left + (RAIL + TABLE_H) * scale, top + RAIL * scale);
    else ctx.setTransform(scale, 0, 0, scale, left + RAIL * scale, top + RAIL * scale);
}

// La table sans les billes, dessinée une fois par taille
let tableCache: { key: string; canvas: HTMLCanvasElement } | null = null;

export function tableImage(width: number, height: number, vertical: boolean, kitchen: boolean, style: PoolTable): HTMLCanvasElement {
    const key = `${width}x${height}:${vertical}:${kitchen}:${style.id}`;
    if (tableCache?.key === key) return tableCache.canvas;
    const canvas = tableCache?.canvas ?? document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    tableTransform(ctx, width / (vertical ? VIEW_H : VIEW_W), vertical);
    drawTable(ctx, kitchen, style);
    tableCache = {key, canvas};
    return canvas;
}

export function drawTable(ctx: CanvasRenderingContext2D, kitchen: boolean, style: PoolTable) {
    // cadre en bois
    const wood = ctx.createLinearGradient(0, -RAIL, 0, TABLE_H + RAIL);
    style.wood.forEach((c, i) => wood.addColorStop(i / 2, c));
    ctx.fillStyle = wood;
    ctx.beginPath();
    ctx.roundRect(-RAIL, -RAIL, VIEW_W, VIEW_H, 6);
    ctx.fill();
    ctx.strokeStyle = style.woodLine;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.roundRect(-RAIL + 0.6, -RAIL + 0.6, VIEW_W - 1.2, VIEW_H - 1.2, 5.5);
    ctx.stroke();
    // bandes (un peu plus foncées que le tapis)
    ctx.fillStyle = style.cushion;
    ctx.fillRect(-2.6, -2.6, TABLE_W + 5.2, TABLE_H + 5.2);
    // tapis, plus clair au centre
    const felt = ctx.createRadialGradient(TABLE_W / 2, TABLE_H / 2, 10, TABLE_W / 2, TABLE_H / 2, TABLE_W * 0.62);
    felt.addColorStop(0, style.felt[0]);
    felt.addColorStop(1, style.felt[1]);
    ctx.fillStyle = felt;
    ctx.fillRect(0, 0, TABLE_W, TABLE_H);
    // ombre des bandes sur le tapis
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, TABLE_W - 1, TABLE_H - 1);
    // losanges sur le bois
    ctx.fillStyle = style.diamond;
    const diamond = (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y - 1);
        ctx.lineTo(x + 0.7, y);
        ctx.lineTo(x, y + 1);
        ctx.lineTo(x - 0.7, y);
        ctx.closePath();
        ctx.fill();
    };
    for (let i = 1; i < 8; i++) {
        if (i === 4) continue;
        diamond(TABLE_W * i / 8, -RAIL / 2 - 1);
        diamond(TABLE_W * i / 8, TABLE_H + RAIL / 2 + 1);
    }
    for (let i = 1; i < 4; i++) {
        diamond(-RAIL / 2 - 1, TABLE_H * i / 4);
        diamond(TABLE_W + RAIL / 2 + 1, TABLE_H * i / 4);
    }
    // ligne de casse (pour la casse) et point du fond
    if (kitchen) {
        ctx.strokeStyle = style.mark;
        ctx.lineWidth = 0.35;
        ctx.setLineDash([1.6, 1.6]);
        ctx.beginPath();
        ctx.moveTo(KITCHEN_X, 0);
        ctx.lineTo(KITCHEN_X, TABLE_H);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    ctx.fillStyle = style.mark;
    ctx.beginPath();
    ctx.arc(FOOT_SPOT.x, FOOT_SPOT.y, 0.55, 0, Math.PI * 2);
    ctx.fill();
    // poches : un trou profond bordé de cuir
    for (const p of POCKETS) {
        const r = p.r - 0.4;
        ctx.fillStyle = style.pocket;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 0.7, 0, Math.PI * 2);
        ctx.fill();
        const hole = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        hole.addColorStop(0, "#000");
        hole.addColorStop(0.75, "#05070a");
        hole.addColorStop(1, "#1c1c1c");
        ctx.fillStyle = hole;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Ombre douce d'une bille sur le tapis (lumière en haut à gauche)
export function drawShadow(ctx: CanvasRenderingContext2D, p: Pos) {
    const r = BALL_R * 1.25, x = p.x + 0.9, y = p.y + 1.1;
    const shadow = ctx.createRadialGradient(x, y, 0, x, y, r);
    shadow.addColorStop(0, "rgba(0,0,0,0.45)");
    shadow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

export function drawBall(ctx: CanvasRenderingContext2D, b: number, p: Pos, m: Orientation, px: number, upright: number, set: PoolBalls, scale = 1) {
    const size = Math.max(8, Math.round(2 * BALL_R * px));
    const r = BALL_R * scale;
    ctx.drawImage(ballSprite(b, m, size, upright, set), p.x - r, p.y - r, 2 * r, 2 * r);
}

// La queue (en unités de table) : sa pointe à `dist` du centre de la blanche, à l'opposé de la direction visée
export function drawCue(ctx: CanvasRenderingContext2D, cue: CueView, style: PoolCue) {
    ctx.save();
    ctx.globalAlpha = cue.alpha;
    const dx = Math.cos(cue.angle), dy = Math.sin(cue.angle);
    ctx.translate(cue.at.x - dx * cue.dist - dy * cue.side, cue.at.y - dy * cue.dist + dx * cue.side);
    ctx.rotate(cue.angle + Math.PI);
    // la queue part le long de x, de la pointe (0) au talon (L), et s'élargit
    const L = 120;
    const width = (x: number) => 0.55 + 0.75 * x / L;
    const piece = (from: number, to: number, colors: string[]) => {
        const grad = ctx.createLinearGradient(0, -width(to), 0, width(to));
        colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(from, -width(from));
        ctx.lineTo(to, -width(to));
        ctx.lineTo(to, width(to));
        ctx.lineTo(from, width(from));
        ctx.closePath();
        ctx.fill();
    };
    // ombre portée sur le tapis, vers le bas à droite de la table (décalage ramené dans le repère tourné de la queue)
    ctx.save();
    const back = -(cue.angle + Math.PI);
    ctx.translate(1.4 * Math.cos(back) - 1.8 * Math.sin(back), 1.4 * Math.sin(back) + 1.8 * Math.cos(back));
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.moveTo(0, -width(0));
    ctx.lineTo(L, -width(L));
    ctx.lineTo(L, width(L));
    ctx.lineTo(0, width(0));
    ctx.fill();
    ctx.restore();
    piece(0, 0.9, style.tip);
    piece(0.9, 3, style.ferrule);
    piece(3, 74, style.shaft);
    piece(74, 76, style.joint);
    piece(76, 116, style.butt);
    // incrustations du talon (avec leur halo)
    if (style.glow) {
        ctx.shadowColor = style.glow;
        ctx.shadowBlur = 2.5;
    }
    for (const x of style.inlays) piece(x, x + 1.2, style.inlay);
    ctx.shadowBlur = 0;
    piece(116, L, style.cap);
    ctx.restore();
}

// side : décalage de la pointe vers la droite du joueur (unités de table), pour l'effet latéral
export type CueView = { at: Pos; angle: number; dist: number; alpha: number; side: number };

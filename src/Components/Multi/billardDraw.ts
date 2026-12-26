import {FOOT_SPOT, KITCHEN_X} from "../../../backend/src/utils/billard.ts";
import {
    BALL_R, CORNER_JAW, CORNER_MOUTH, CUSHION_W, POCKETS, type Pos, SIDE_JAW, SIDE_MOUTH, TABLE_H, TABLE_W,
} from "../../../backend/src/utils/billardPhysics.ts";
import type {PoolBalls, PoolCue, PoolTable} from "../../Services/poolStyles.ts";
import {ballSprite, type Orientation} from "./billardBalls.ts";

/*
 * Dessin du billard dans un canvas, en unités de table : la table (cadre, tapis, poches), les billes et leur ombre,
 * la queue. Les couleurs viennent des styles de la boutique (Services/poolStyles.ts). Utilisé par la partie
 * (Billard.tsx) et par les aperçus de la boutique.
 * Mesures d'une table de 9 pieds aux normes WPA, comme la physique (1 unité = 1/2 pouce) : bandes de 2 pouces, cadre
 * de 5 1/2 pouces bandes comprises, 18 mouches espacées de 12 1/2 pouces, au centre à 3 11/16 pouces du nez des
 * bandes ; queue de 58 pouces, procédé de 13 mm.
 */

// cadre autour du tapis (bandes comprises), et taille de la table entière
export const RAIL = 11;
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

// Bandes : épaisseur (vers l'extérieur du tapis), comme dans la physique
const CUSHION = CUSHION_W;
// Mouches : centre à 3 11/16 pouces du nez des bandes, losange de 1 × 7/16 pouce
const SIGHT = 7.375;

// Petit hasard répétable (grain du bois, fibres du tapis : la même table à chaque dessin)
function seeded(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Fibres du tapis : un bruit fin, en pixels de l'écran
let feltNoise: HTMLCanvasElement | null = null;
function noiseTile(): HTMLCanvasElement {
    if (feltNoise) return feltNoise;
    const size = 160;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(size, size);
    const random = seeded(7);
    for (let i = 0; i < size * size; i++) {
        const v = random();
        image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = v > 0.5 ? 255 : 0;
        image.data[i * 4 + 3] = Math.round(Math.abs(v - 0.5) * 2 * 9);
    }
    ctx.putImageData(image, 0, 0);
    feltNoise = canvas;
    return canvas;
}

// Pixels de l'écran par unité de table, d'après la transformation en cours
const pixelsPerUnit = (ctx: CanvasRenderingContext2D) => {
    const m = ctx.getTransform();
    return Math.sqrt(m.a * m.a + m.b * m.b) || 1;
};

// Mélange de deux couleurs #rrggbb (t : part de la seconde)
function mix(a: string, b: string, t: number): string {
    const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
    return `rgb(${pa.map((c, i) => Math.round(c + (pb[i]! - c) * t)).join(",")})`;
}

// Les 6 segments de bande, chacun : nez contre le tapis (de, à), côté extérieur (normale vers l'extérieur) et recul
// des mâchoires à chaque bout (coin : 142°, milieu : 104°)
type Cushion = { from: Pos; to: Pos; out: Pos; jaws: [number, number] };
function cushions(): Cushion[] {
    const w = TABLE_W, h = TABLE_H, c = CORNER_MOUTH, m = SIDE_MOUTH, cj = CORNER_JAW, sj = SIDE_JAW;
    return [
        {from: {x: c, y: 0}, to: {x: w / 2 - m, y: 0}, out: {x: 0, y: -1}, jaws: [cj, sj]},
        {from: {x: w / 2 + m, y: 0}, to: {x: w - c, y: 0}, out: {x: 0, y: -1}, jaws: [sj, cj]},
        {from: {x: c, y: h}, to: {x: w / 2 - m, y: h}, out: {x: 0, y: 1}, jaws: [cj, sj]},
        {from: {x: w / 2 + m, y: h}, to: {x: w - c, y: h}, out: {x: 0, y: 1}, jaws: [sj, cj]},
        {from: {x: 0, y: c}, to: {x: 0, y: h - c}, out: {x: -1, y: 0}, jaws: [cj, cj]},
        {from: {x: w, y: c}, to: {x: w, y: h - c}, out: {x: 1, y: 0}, jaws: [cj, cj]},
    ];
}

// Contour d'un segment de bande : le nez contre le tapis, l'arrière collé au bois, les mâchoires en biais vers la poche
function cushionPath(ctx: CanvasRenderingContext2D, k: Cushion) {
    const dx = Math.sign(k.to.x - k.from.x), dy = Math.sign(k.to.y - k.from.y);
    ctx.beginPath();
    ctx.moveTo(k.from.x, k.from.y);
    ctx.lineTo(k.to.x, k.to.y);
    ctx.lineTo(k.to.x + k.out.x * CUSHION + dx * k.jaws[1], k.to.y + k.out.y * CUSHION + dy * k.jaws[1]);
    ctx.lineTo(k.from.x + k.out.x * CUSHION - dx * k.jaws[0], k.from.y + k.out.y * CUSHION - dy * k.jaws[0]);
    ctx.closePath();
}

export function drawTable(ctx: CanvasRenderingContext2D, kitchen: boolean, style: PoolTable) {
    const px = pixelsPerUnit(ctx);
    const random = seeded(style.id.length * 977 + style.wood[1].charCodeAt(2));
    const [, woodMid, woodDark] = style.wood;

    // ---- cadre : bois verni, arrondi, éclairé par-dessus ----
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-RAIL, -RAIL, VIEW_W, VIEW_H, 5);
    ctx.clip();
    ctx.fillStyle = woodMid;
    ctx.fillRect(-RAIL, -RAIL, VIEW_W, VIEW_H);
    // veines du bois, dans le sens de chaque côté
    ctx.lineCap = "round";
    for (let i = 0; i < 140; i++) {
        const horizontal = i < 90;
        const along = horizontal ? VIEW_W : VIEW_H;
        const start = -RAIL + random() * along * 0.9 - along * 0.2;
        const length = along * (0.25 + random() * 0.6);
        const side = random() < 0.5;
        const across = side ? -RAIL + random() * (RAIL - CUSHION + 0.6) : (horizontal ? TABLE_H : TABLE_W) + CUSHION - 0.6 + random() * (RAIL - CUSHION + 0.6);
        const wave = (random() - 0.5) * 0.9;
        ctx.strokeStyle = random() < 0.55 ? `rgba(0,0,0,${0.05 + random() * 0.12})` : `rgba(255,236,200,${0.03 + random() * 0.07})`;
        ctx.lineWidth = Math.max(0.6 / px, 0.08 + random() * 0.35);
        ctx.beginPath();
        if (horizontal) {
            ctx.moveTo(start, across);
            ctx.bezierCurveTo(start + length / 3, across + wave, start + length * 2 / 3, across - wave, start + length, across + wave / 2);
        } else {
            ctx.moveTo(across, start);
            ctx.bezierCurveTo(across + wave, start + length / 3, across - wave, start + length * 2 / 3, across + wave / 2, start + length);
        }
        ctx.stroke();
    }
    ctx.restore();
    // relief : chaque côté du cadre bombé (clair au sommet, sombre vers les bords)
    const railSide = (x: number, y: number, w: number, h: number, vertical: boolean, outerFirst: boolean) => {
        const g = vertical ? ctx.createLinearGradient(x, 0, x + w, 0) : ctx.createLinearGradient(0, y, 0, y + h);
        const stops: [number, string][] = [
            [0, "rgba(0,0,0,0.4)"], [0.12, "rgba(0,0,0,0.06)"], [0.38, "rgba(255,240,210,0.2)"], [0.6, "rgba(255,240,210,0.06)"],
            [0.86, "rgba(0,0,0,0.1)"], [1, "rgba(0,0,0,0.35)"],
        ];
        for (const [t, c] of stops) g.addColorStop(outerFirst ? t : 1 - t, c);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
    };
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-RAIL, -RAIL, VIEW_W, VIEW_H, 5);
    ctx.clip();
    railSide(-RAIL, -RAIL, VIEW_W, RAIL, false, true);
    railSide(-RAIL, TABLE_H, VIEW_W, RAIL, false, false);
    railSide(-RAIL, -RAIL, RAIL, VIEW_H, true, true);
    railSide(TABLE_W, -RAIL, RAIL, VIEW_H, true, false);
    ctx.restore();
    // liseré sur le dessus du cadre, et teinte du style
    ctx.strokeStyle = style.woodLine;
    ctx.lineWidth = Math.max(1 / px, 0.22);
    ctx.beginPath();
    ctx.roundRect(-RAIL + 0.45, -RAIL + 0.45, VIEW_W - 0.9, VIEW_H - 0.9, 4.6);
    ctx.stroke();
    ctx.strokeStyle = mix(woodDark, "#000000", 0.4);
    ctx.lineWidth = Math.max(1 / px, 0.3);
    ctx.beginPath();
    ctx.roundRect(-RAIL, -RAIL, VIEW_W, VIEW_H, 5);
    ctx.stroke();

    // ---- incrustations de nacre ----
    const mid = SIGHT;
    // `across` : le losange est couché (côtés courts de la table)
    const pearl = (x: number, y: number, across = false) => {
        ctx.save();
        ctx.translate(x, y);
        if (across) ctx.rotate(Math.PI / 2);
        ctx.translate(-x, -y);
        const g = ctx.createRadialGradient(x - 0.25, y - 0.3, 0, x, y, 0.9);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.55, style.diamond);
        g.addColorStop(1, mix(style.diamond.length === 7 ? style.diamond : "#f3e7c9", "#000000", 0.35));
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.beginPath();
        ctx.ellipse(x, y + 0.12, 0.5, 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x, y - 1);
        ctx.lineTo(x + 0.44, y);
        ctx.lineTo(x, y + 1);
        ctx.lineTo(x - 0.44, y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    };
    for (let i = 1; i < 8; i++) {
        if (i === 4) continue;
        pearl(TABLE_W * i / 8, -mid);
        pearl(TABLE_W * i / 8, TABLE_H + mid);
    }
    for (let i = 1; i < 4; i++) {
        pearl(-mid, TABLE_H * i / 4, true);
        pearl(TABLE_W + mid, TABLE_H * i / 4, true);
    }

    // ---- tapis : couleur, lumière de la lampe au centre, fibres ----
    ctx.save();
    ctx.beginPath();
    ctx.rect(-CUSHION, -CUSHION, TABLE_W + 2 * CUSHION, TABLE_H + 2 * CUSHION);
    ctx.clip();
    const felt = ctx.createRadialGradient(TABLE_W / 2, TABLE_H * 0.45, 4, TABLE_W / 2, TABLE_H / 2, TABLE_W * 0.6);
    felt.addColorStop(0, mix(style.felt[0], "#ffffff", 0.1));
    felt.addColorStop(0.55, style.felt[0]);
    felt.addColorStop(1, style.felt[1]);
    ctx.fillStyle = felt;
    ctx.fillRect(-CUSHION, -CUSHION, TABLE_W + 2 * CUSHION, TABLE_H + 2 * CUSHION);
    const pattern = ctx.createPattern(noiseTile(), "repeat");
    if (pattern) {
        pattern.setTransform(new DOMMatrix().scale(1 / px));
        ctx.fillStyle = pattern;
        ctx.fillRect(-CUSHION, -CUSHION, TABLE_W + 2 * CUSHION, TABLE_H + 2 * CUSHION);
    }
    // ligne de casse et point du fond, tracés à la craie
    if (kitchen) {
        ctx.strokeStyle = style.mark;
        ctx.lineWidth = Math.max(1 / px, 0.25);
        ctx.setLineDash([1.2, 1.2]);
        ctx.beginPath();
        ctx.moveTo(KITCHEN_X, 0);
        ctx.lineTo(KITCHEN_X, TABLE_H);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    ctx.fillStyle = style.mark;
    ctx.beginPath();
    ctx.arc(FOOT_SPOT.x, FOOT_SPOT.y, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // ---- fond noir des poches : sur le tapis, sous les bandes et les plaques ; un grand disque (bord peu courbé) ----
    ctx.restore();
    for (const pocket of POCKETS) {
        const p = visualHole(pocket), r = p.black;
        const hole = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        hole.addColorStop(0, "#000000");
        hole.addColorStop(0.75, "#040506");
        hole.addColorStop(1, "#111317");
        ctx.fillStyle = hole;
        // visible sur le tapis, entre les mâchoires, et par l'ouverture de la plaque ; pas ailleurs sur le bois
        ctx.save();
        ctx.beginPath();
        ctx.rect(-CUSHION, -CUSHION, TABLE_W + 2 * CUSHION, TABLE_H + 2 * CUSHION);
        ctx.clip();
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
    }
    // les bandes restent dans le rectangle du tapis
    ctx.save();
    ctx.beginPath();
    ctx.rect(-CUSHION, -CUSHION, TABLE_W + 2 * CUSHION, TABLE_H + 2 * CUSHION);
    ctx.clip();

    // ---- bandes : ombre portée sur le tapis, puis la bande bombée ----
    const segments = cushions();
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 2.2 * px;
    ctx.fillStyle = style.cushion;
    for (const k of segments) {
        ctx.shadowOffsetX = -k.out.x * 0.7 * px;
        ctx.shadowOffsetY = -k.out.y * 0.7 * px + 0.3 * px;
        cushionPath(ctx, k);
        ctx.fill();
    }
    ctx.restore();
    for (const k of segments) {
        const nose = {x: (k.from.x + k.to.x) / 2, y: (k.from.y + k.to.y) / 2};
        const g = ctx.createLinearGradient(nose.x, nose.y, nose.x + k.out.x * CUSHION, nose.y + k.out.y * CUSHION);
        g.addColorStop(0, mix(style.felt[0], "#ffffff", 0.16));
        g.addColorStop(0.18, style.felt[0]);
        g.addColorStop(0.6, style.cushion);
        g.addColorStop(1, mix(style.cushion, "#000000", 0.28));
        ctx.fillStyle = g;
        cushionPath(ctx, k);
        ctx.fill();
        if (pattern) {
            ctx.fillStyle = pattern;
            ctx.fill();
        }
        // arête éclairée du nez de la bande
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.lineWidth = Math.max(1 / px, 0.16);
        ctx.beginPath();
        ctx.moveTo(k.from.x, k.from.y);
        ctx.lineTo(k.to.x, k.to.y);
        ctx.stroke();
    }
    ctx.restore();

    // ---- plaques de métal autour des poches, sur le bois seulement (ni bandes ni tapis) ----
    const onWood = () => {
        ctx.beginPath();
        ctx.rect(-RAIL, -RAIL, VIEW_W, VIEW_H);
        ctx.rect(-CUSHION, -CUSHION, TABLE_W + 2 * CUSHION, TABLE_H + 2 * CUSHION);
        ctx.clip("evenodd");
    };
    // les plaques sont percées : on voit le fond noir dessous
    const pierced = () => {
        ctx.beginPath();
        ctx.rect(-RAIL, -RAIL, VIEW_W, VIEW_H);
        for (const pocket of POCKETS) {
            const p = visualHole(pocket);
            ctx.moveTo(p.x + p.r, p.y);
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        }
        ctx.clip("evenodd");
    };
    ctx.save();
    onWood();
    pierced();
    for (const p of POCKETS) drawPlate(ctx, visualHole(p), style.plate ?? CHROME, px);
    ctx.restore();

    // ---- rebord en métal autour de l'ouverture des plaques ----
    for (const pocket of POCKETS) {
        const p = visualHole(pocket);
        ctx.save();
        onWood();
        drawLip(ctx, p, p.r, style.plate ?? CHROME, px);
        ctx.restore();
    }

    // ---- la lampe au-dessus : un peu plus de lumière au centre, les coins dans l'ombre ----
    const lamp = ctx.createRadialGradient(TABLE_W / 2, TABLE_H / 2, TABLE_H * 0.3, TABLE_W / 2, TABLE_H / 2, TABLE_W * 0.66);
    lamp.addColorStop(0, "rgba(255,250,235,0.08)");
    lamp.addColorStop(0.65, "rgba(0,0,0,0)");
    lamp.addColorStop(1, "rgba(0,0,0,0.14)");
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.roundRect(-RAIL, -RAIL, VIEW_W, VIEW_H, 5);
    ctx.fill();
}

// Trou dessiné (la physique ne change pas) : `out`, décalage vers l'extérieur depuis le centre de la poche ; `r`,
// ouverture de la plaque, qui passe par l'arrière des mâchoires (pas plus large que l'écart entre les bandes) ;
// `black`, rayon du fond noir, posé sur le tapis et caché par les bandes, qui remplit l'entrée de la poche
const HOLE_CORNER = {out: 2.1, r: 4.37, black: 6.4};
const HOLE_SIDE = {out: 0.6, r: 4.27, black: 5.4};
function visualHole(p: Pos & { r: number }): Pos & { r: number; black: number } {
    const corner = p.x <= 0 || p.x >= TABLE_W;
    const {out, r, black} = corner ? HOLE_CORNER : HOLE_SIDE;
    const sx = corner ? Math.sign(p.x - TABLE_W / 2) : 0, sy = Math.sign(p.y - TABLE_H / 2);
    return {x: p.x + sx * out, y: p.y + sy * out, r, black};
}

// Métal des plaques par défaut : chrome (clair, moyen, sombre)
const CHROME: [string, string, string] = ["#f4f6f9", "#a7afba", "#4f5763"];

// Plaque d'une poche, sur la largeur du cadre : au coin, elle enveloppe l'angle (coin extérieur arrondi comme le
// cadre) ; au milieu, un rectangle en travers du cadre. Biseau tout autour (du bord sombre vers la face claire), face
// en métal poli ; deux vis sur celles du milieu.
const PLATE_BEVEL = 0.9;
function drawPlate(ctx: CanvasRenderingContext2D, p: Pos & { r: number }, [light, mid, dark]: [string, string, string], px: number) {
    const corner = p.x <= 0 || p.x >= TABLE_W;
    // centre de la poche dans le cadre : de combien (au coin, sur chaque côté)
    const inset = p.y < 0 ? -p.y : Math.max(0, p.y - TABLE_H);
    // jusqu'où la plaque va le long du cadre, depuis le coin (coin) ou le centre de la poche (milieu) : juste après le trou
    const a = p.r + 1.35 - (corner ? inset : 0);
    ctx.save();
    // repère : au coin de la table (coin) ou sur le bord du tapis face à la poche (milieu), x et y vers l'intérieur
    if (corner) {
        ctx.translate(p.x < TABLE_W / 2 ? 0 : TABLE_W, p.y < TABLE_H / 2 ? 0 : TABLE_H);
        ctx.scale(p.x < TABLE_W / 2 ? 1 : -1, p.y < TABLE_H / 2 ? 1 : -1);
    } else {
        ctx.translate(p.x, p.y);
        if (p.y > TABLE_H / 2) ctx.scale(1, -1);
    }
    const top = corner ? -RAIL : -RAIL + inset;
    // contour, rentré de `d` (pour le biseau)
    const shape = (d: number) => {
        ctx.beginPath();
        if (corner) ctx.roundRect(-RAIL + d, -RAIL + d, RAIL + a - 2 * d, RAIL + a - 2 * d, [Math.max(0.2, 5 - d), 0.6, a, 0.6]);
        else ctx.roundRect(-a + d, top + d, 2 * a - 2 * d, RAIL + a, [0.6, 0.6, 0, 0]);
    };
    // ombre portée sur le bois
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 1.2 * px;
    ctx.shadowOffsetY = 0.3 * px;
    ctx.fillStyle = dark;
    shape(0);
    ctx.fill();
    ctx.restore();
    // biseau : des bords sombres vers la face, par fines couches
    const steps = 8;
    for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        ctx.fillStyle = mix(dark, light, 0.15 + 0.85 * t * t);
        shape(PLATE_BEVEL * t);
        ctx.fill();
    }
    // face : métal poli, reflets en biais
    const g = ctx.createLinearGradient(-RAIL, top, a, a);
    g.addColorStop(0, light);
    g.addColorStop(0.35, mid);
    g.addColorStop(0.5, light);
    g.addColorStop(0.68, mid);
    g.addColorStop(1, mix(mid, dark, 0.4));
    ctx.fillStyle = g;
    shape(PLATE_BEVEL);
    ctx.fill();
    // arête nette entre biseau et face, et bord extérieur
    ctx.lineWidth = Math.max(1 / px, 0.12);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    shape(PLATE_BEVEL);
    ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    shape(0);
    ctx.stroke();
    // vis de fixation, sur la face
    const screw = (x: number, y: number) => {
        const s = ctx.createRadialGradient(x - 0.12, y - 0.12, 0, x, y, 0.4);
        s.addColorStop(0, light);
        s.addColorStop(1, dark);
        ctx.fillStyle = s;
        ctx.beginPath();
        ctx.arc(x, y, 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.55)";
        ctx.lineWidth = Math.max(1 / px, 0.08);
        ctx.beginPath();
        ctx.moveTo(x - 0.22, y);
        ctx.lineTo(x + 0.22, y);
        ctx.stroke();
    };
    if (!corner) {
        screw(-a + 1.7, top + 1.7);
        screw(a - 1.7, top + 1.7);
    }
    ctx.restore();
}

// Rebord en métal autour d'un trou : un anneau biseauté (clair vers le trou, sombre dehors)
function drawLip(ctx: CanvasRenderingContext2D, p: Pos, r: number, [light, mid, dark]: [string, string, string], px: number) {
    const width = 0.75, steps = 6;
    for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        ctx.strokeStyle = t < 0.6 ? mix(dark, mid, t / 0.6) : mix(mid, light, (t - 0.6) / 0.4);
        ctx.lineWidth = Math.max(1 / px, width / steps * 1.6);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + width * (1 - t), 0, Math.PI * 2);
        ctx.stroke();
    }
}

// Ombre d'une bille sur le tapis : le contact, net, et l'ombre douce portée à l'opposé de la lumière (en haut à gauche)
export function drawShadow(ctx: CanvasRenderingContext2D, p: Pos) {
    const ox = BALL_R * 0.37, oy = BALL_R * 0.43;
    const soft = ctx.createRadialGradient(p.x + ox, p.y + oy, BALL_R * 0.2, p.x + ox, p.y + oy, BALL_R * 1.45);
    soft.addColorStop(0, "rgba(0,0,0,0.42)");
    soft.addColorStop(0.6, "rgba(0,0,0,0.16)");
    soft.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = soft;
    ctx.beginPath();
    ctx.arc(p.x + ox, p.y + oy, BALL_R * 1.45, 0, Math.PI * 2);
    ctx.fill();
    const cx = BALL_R * 0.12, cy = BALL_R * 0.15;
    const contact = ctx.createRadialGradient(p.x + cx, p.y + cy, 0, p.x + cx, p.y + cy, BALL_R * 0.95);
    contact.addColorStop(0, "rgba(0,0,0,0.5)");
    contact.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = contact;
    ctx.beginPath();
    ctx.arc(p.x + cx, p.y + cy, BALL_R * 0.95, 0, Math.PI * 2);
    ctx.fill();
}

export function drawBall(ctx: CanvasRenderingContext2D, b: number, p: Pos, m: Orientation, px: number, upright: number, set: PoolBalls, scale = 1, numbered = false) {
    const size = Math.max(8, Math.round(2 * BALL_R * px));
    const r = BALL_R * scale;
    ctx.drawImage(ballSprite(b, m, size, upright, set, numbered), p.x - r, p.y - r, 2 * r, 2 * r);
}

// La queue (en unités de table) : sa pointe à `dist` du centre de la blanche, à l'opposé de la direction visée
export function drawCue(ctx: CanvasRenderingContext2D, cue: CueView, style: PoolCue) {
    ctx.save();
    ctx.globalAlpha = cue.alpha;
    const dx = Math.cos(cue.angle), dy = Math.sin(cue.angle);
    ctx.translate(cue.at.x - dx * cue.dist - dy * cue.side, cue.at.y - dy * cue.dist + dx * cue.side);
    ctx.rotate(cue.angle + Math.PI);
    // la queue part le long de x, de la pointe (0) au talon (L), et s'élargit
    const L = 116;
    const width = (x: number) => 0.51 + 0.74 * x / L;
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
    // reflet du vernis le long de la queue, et l'embout arrondi
    const shine = ctx.createLinearGradient(0, 0, L, 0);
    shine.addColorStop(0, "rgba(255,255,255,0)");
    shine.addColorStop(0.08, "rgba(255,255,255,0.4)");
    shine.addColorStop(0.7, "rgba(255,255,255,0.22)");
    shine.addColorStop(1, "rgba(255,255,255,0.08)");
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.moveTo(1, -width(1) * 0.62);
    ctx.lineTo(L - 1, -width(L - 1) * 0.62);
    ctx.lineTo(L - 1, -width(L - 1) * 0.36);
    ctx.lineTo(1, -width(1) * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = style.cap[0];
    ctx.beginPath();
    ctx.ellipse(L, 0, 0.5, width(L), 0, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.restore();
}

// side : décalage de la pointe vers la droite du joueur (unités de table), pour l'effet latéral
export type CueView = { at: Pos; angle: number; dist: number; alpha: number; side: number };

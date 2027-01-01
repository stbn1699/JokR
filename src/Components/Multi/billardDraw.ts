import {FOOT_SPOT, KITCHEN_X} from "../../../backend/src/utils/billard.ts";
import {
    BALL_R, CORNER_JAW, CORNER_MOUTH, CUSHION_W, INCH, POCKETS, type Pos, SIDE_JAW, SIDE_MOUTH, TABLE_H, TABLE_W,
} from "../../../backend/src/utils/billardPhysics.ts";
import {CUE_LOOK, TABLE_LOOK} from "./billardLook.ts";
import {ballSprite, type Orientation} from "./billardBalls.ts";

/*
 * Dessin du billard dans un canvas, en unités de table : la table (cadre, tapis, poches), les billes et leur ombre,
 * la queue. Couleurs : billardLook.ts.
 * Mesures d'une vraie table de bar, comme la physique (INCH : un pouce) : bandes de 2 pouces, mouches à 3 11/16 pouces
 * du nez des bandes, queue de 58 pouces, procédé de 13 mm.
 */

// cadre autour du tapis (bandes comprises), et taille de la table entière (proportions reprises dans Multi.scss)
export const RAIL = 13.5;
export const VIEW_W = TABLE_W + 2 * RAIL;
export const VIEW_H = TABLE_H + 2 * RAIL;

// Repère de la table dans un canvas de `scale` pixels par unité (debout : x de la table vers le bas, y vers la gauche)
export function tableTransform(ctx: CanvasRenderingContext2D, scale: number, vertical: boolean, left = 0, top = 0) {
    if (vertical) ctx.setTransform(0, scale, -scale, 0, left + (RAIL + TABLE_H) * scale, top + RAIL * scale);
    else ctx.setTransform(scale, 0, 0, scale, left + RAIL * scale, top + RAIL * scale);
}

// La table sans les billes, dessinée une fois par taille
let tableCache: { key: string; canvas: HTMLCanvasElement } | null = null;

export function tableImage(width: number, height: number, vertical: boolean, kitchen: boolean): HTMLCanvasElement {
    const key = `${width}x${height}:${vertical}:${kitchen}`;
    if (tableCache?.key === key) return tableCache.canvas;
    const canvas = tableCache?.canvas ?? document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    tableTransform(ctx, width / (vertical ? VIEW_H : VIEW_W), vertical);
    drawTable(ctx, kitchen);
    tableCache = {key, canvas};
    return canvas;
}

// Bandes : épaisseur (vers l'extérieur du tapis), comme dans la physique
const CUSHION = CUSHION_W;
// Mouches : centre à 3 11/16 pouces du nez des bandes, losange de 1 × 7/16 pouce
const SIGHT = 3.6875 * INCH;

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

// Mélange de deux couleurs, #rrggbb ou rgb(…) (t : part de la seconde)
const channels = (color: string) => color.startsWith("#") ? [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)) : color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
function mix(a: string, b: string, t: number): string {
    const pa = channels(a), pb = channels(b);
    return `rgb(${pa.map((v, i) => Math.round(v + (pb[i]! - v) * t)).join(",")})`;
}

// Bruit doux répétable (valeurs au hasard aux points entiers, lissées entre eux)
function softNoise(seed: number) {
    const at = (x: number, y: number) => {
        let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    return (x: number, y: number) => {
        const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
        const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
        const top = at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u, bottom = at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u;
        return top * (1 - v) + bottom * v;
    };
}

// Planche de bois, veines dans la longueur. Elle couvre la moitié du grand côté : le raccord tombe sous la poche du milieu
const PLANK = {w: VIEW_W / 2, h: RAIL, px: 9};
let plankCache: HTMLCanvasElement | null = null;
function plank(): HTMLCanvasElement {
    if (plankCache) return plankCache;
    const w = Math.round(PLANK.w * PLANK.px), h = Math.round(PLANK.h * PLANK.px);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(w, h);
    const [light, mid, dark] = TABLE_LOOK.wood.map(channels) as [number[], number[], number[]];
    const noise = softNoise(17_600);
    for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
            const x = px / PLANK.px, y = py / PLANK.px;
            // cernes étirés et ondulés, fil du bois, et pores sombres
            const flow = y * 0.55 + noise(x * 0.035, y * 0.18) * 5;
            const ring = 0.5 + 0.5 * Math.sin(flow * 6.3);
            const fibre = noise(x * 0.35, y * 7);
            const pore = noise(x * 0.9, y * 13) > 0.83 ? 0.16 : 0;
            const t = Math.max(0, Math.min(1, 0.14 + 0.42 * ring * ring + 0.3 * fibre + 0.18 * noise(x * 0.06, y * 0.5) - pore));
            const [a, b, k] = t < 0.5 ? [dark, mid, t * 2] : [mid, light, (t - 0.5) * 1.5];
            const o = (py * w + px) * 4;
            for (let i = 0; i < 3; i++) image.data[o + i] = a[i]! + (b[i]! - a[i]!) * k;
            image.data[o + 3] = 255;
        }
    }
    ctx.putImageData(image, 0, 0);
    plankCache = canvas;
    return canvas;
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

export function drawTable(ctx: CanvasRenderingContext2D, kitchen: boolean) {
    const style = TABLE_LOOK;
    const px = pixelsPerUnit(ctx);
    const woodDark = style.wood[2];
    const metal = style.plate;

    // ---- cadre : quatre planches de bois verni, assemblées en biais dans les coins (sous les plaques) ----
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-RAIL, -RAIL, VIEW_W, VIEW_H, 5);
    ctx.clip();
    const board = plank();
    // `turns` : quarts de tour ; chaque planche est dessinée comme celle du haut, bord extérieur en haut
    for (let turns = 0; turns < 4; turns++) {
        const length = turns % 2 === 0 ? VIEW_W : VIEW_H;
        ctx.save();
        ctx.translate(TABLE_W / 2, TABLE_H / 2);
        ctx.rotate(turns * Math.PI / 2);
        ctx.translate(-length / 2, -(turns % 2 === 0 ? VIEW_H : VIEW_W) / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(length, 0);
        ctx.lineTo(length - RAIL - 1, RAIL + 1);
        ctx.lineTo(RAIL + 1, RAIL + 1);
        ctx.closePath();
        ctx.clip();
        for (let x = 0; x < length; x += PLANK.w) ctx.drawImage(board, x, 0, PLANK.w, PLANK.h);
        // bois bombé : chant sombre, dessus clair, puis il replonge vers la bande
        const wood = RAIL - CUSHION;
        const relief = ctx.createLinearGradient(0, 0, 0, wood);
        for (const [t, color] of [
            [0, "rgba(0,0,0,0.62)"], [0.1, "rgba(0,0,0,0.22)"], [0.22, "rgba(255,240,215,0.12)"], [0.5, "rgba(255,240,215,0.05)"],
            [0.82, "rgba(0,0,0,0.16)"], [1, "rgba(0,0,0,0.6)"],
        ] as const) relief.addColorStop(t, color);
        ctx.fillStyle = relief;
        ctx.fillRect(0, 0, length, wood);
        // vernis : le reflet de la lampe, long et fin, qui s'éteint vers les coins
        const gloss = ctx.createLinearGradient(0, 0, length, 0);
        gloss.addColorStop(0.04, "rgba(255,250,235,0)");
        gloss.addColorStop(0.5, "rgba(255,250,235,0.42)");
        gloss.addColorStop(0.96, "rgba(255,250,235,0)");
        ctx.fillStyle = gloss;
        ctx.fillRect(0, wood * 0.2, length, wood * 0.07);
        ctx.globalAlpha = 0.35;
        ctx.fillRect(0, wood * 0.27, length, wood * 0.14);
        ctx.restore();
    }
    ctx.restore();
    // filet de métal entre le bois et la bande
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = 0.6;
    ctx.strokeRect(-CUSHION - 0.3, -CUSHION - 0.3, TABLE_W + 2 * CUSHION + 0.6, TABLE_H + 2 * CUSHION + 0.6);
    ctx.strokeStyle = metal[1];
    ctx.lineWidth = Math.max(1 / px, 0.2);
    ctx.strokeRect(-CUSHION - 0.6, -CUSHION - 0.6, TABLE_W + 2 * CUSHION + 1.2, TABLE_H + 2 * CUSHION + 1.2);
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
    // la lampe est longue comme la table : une nappe de lumière ovale
    ctx.save();
    ctx.translate(TABLE_W / 2, TABLE_H / 2);
    ctx.scale(1, 0.62);
    const felt = ctx.createRadialGradient(0, 0, 6, 0, 0, TABLE_W * 0.62);
    felt.addColorStop(0, mix(style.felt[0], "#fff3a8", 0.08));
    felt.addColorStop(0.35, style.felt[0]);
    felt.addColorStop(0.72, style.felt[1]);
    felt.addColorStop(1, mix(style.felt[1], "#000000", 0.32));
    ctx.fillStyle = felt;
    ctx.fillRect(-TABLE_W, -TABLE_W, 2 * TABLE_W, 2 * TABLE_W);
    ctx.restore();
    // le poil du tapis, couché dans la longueur
    const random = seeded(41);
    for (let i = 0; i < 420; i++) {
        const x = random() * TABLE_W * 1.1 - 20, y = -CUSHION + random() * (TABLE_H + 2 * CUSHION);
        ctx.fillStyle = random() < 0.5 ? "rgba(255,255,255,0.014)" : "rgba(0,0,0,0.018)";
        ctx.fillRect(x, y, 12 + random() * 50, 0.2 + random() * 0.8);
    }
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
        // le fond est noir ; la paroi de cuir du côté du cadre prend un peu de lumière
        const lean = {x: p.x + Math.sign(TABLE_W / 2 - p.x) * r * 0.2, y: p.y + Math.sign(TABLE_H / 2 - p.y) * r * 0.2};
        const hole = ctx.createRadialGradient(lean.x, lean.y, 0, p.x, p.y, r);
        hole.addColorStop(0, "#000000");
        hole.addColorStop(0.5, "#020203");
        hole.addColorStop(0.8, mix(style.pocket, "#000000", 0.55));
        hole.addColorStop(1, mix(style.pocket, "#8a6a4a", 0.18));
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
    ctx.shadowBlur = 3 * px;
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
        // le nez arrondi accroche la lumière, le dessus est en pente douce, puis l'ombre du bois
        g.addColorStop(0, mix(style.felt[1], "#000000", 0.25));
        g.addColorStop(0.1, mix(style.felt[0], "#ffffff", 0.24));
        g.addColorStop(0.26, style.felt[0]);
        g.addColorStop(0.55, style.cushion);
        g.addColorStop(1, mix(style.cushion, "#000000", 0.45));
        ctx.fillStyle = g;
        cushionPath(ctx, k);
        ctx.fill();
        if (pattern) {
            ctx.fillStyle = pattern;
            ctx.fill();
        }
        // arête éclairée du nez de la bande
        ctx.strokeStyle = "rgba(0,0,0,0.28)";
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
    for (const p of POCKETS) drawPlate(ctx, visualHole(p), metal, px);
    ctx.restore();

    // ---- bourrelet de cuir dans l'ouverture des plaques ----
    for (const pocket of POCKETS) {
        const p = visualHole(pocket);
        ctx.save();
        onWood();
        drawLip(ctx, p, p.r, style.pocket, metal, px);
        ctx.restore();
    }

    // ---- la lampe au-dessus : un peu plus de lumière au centre, les coins dans l'ombre ----
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-RAIL, -RAIL, VIEW_W, VIEW_H, 5);
    ctx.clip();
    ctx.translate(TABLE_W / 2, TABLE_H / 2);
    ctx.scale(1, 0.62);
    const lamp = ctx.createRadialGradient(0, 0, TABLE_H * 0.3, 0, 0, TABLE_W * 0.68);
    lamp.addColorStop(0, "rgba(255,240,190,0.035)");
    lamp.addColorStop(0.55, "rgba(0,0,0,0)");
    lamp.addColorStop(1, "rgba(0,0,0,0.3)");
    ctx.fillStyle = lamp;
    ctx.fillRect(-TABLE_W, -TABLE_W, 2 * TABLE_W, 2 * TABLE_W);
    ctx.restore();
}

// Trou dessiné (la physique ne change pas) : `out`, décalage vers l'extérieur depuis le centre de la poche ; `r`,
// ouverture de la plaque, qui passe par l'arrière des mâchoires (pas plus large que l'écart entre les bandes) ;
// `black`, rayon du fond noir, posé sur le tapis et caché par les bandes, qui remplit l'entrée de la poche
const HOLE_CORNER = {out: 1.05 * INCH, r: 2.185 * INCH, black: 3.2 * INCH};
const HOLE_SIDE = {out: 0.3 * INCH, r: 2.135 * INCH, black: 2.7 * INCH};
function visualHole(p: Pos & { r: number }): Pos & { r: number; black: number } {
    const corner = p.x <= 0 || p.x >= TABLE_W;
    const {out, r, black} = corner ? HOLE_CORNER : HOLE_SIDE;
    const sx = corner ? Math.sign(p.x - TABLE_W / 2) : 0, sy = Math.sign(p.y - TABLE_H / 2);
    return {x: p.x + sx * out, y: p.y + sy * out, r, black};
}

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
        ctx.fillStyle = mix(dark, mid, 0.1 + 0.9 * t * t);
        shape(PLATE_BEVEL * t);
        ctx.fill();
    }
    // face : métal poli, reflets en biais
    const g = ctx.createLinearGradient(-RAIL, top, a, a);
    g.addColorStop(0, mix(light, mid, 0.35));
    g.addColorStop(0.3, mid);
    g.addColorStop(0.46, light);
    g.addColorStop(0.56, mix(light, mid, 0.6));
    g.addColorStop(1, mix(mid, dark, 0.55));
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

// Bourrelet de cuir autour d'un trou (rond, éclairé au milieu), avec un filet de métal dehors
function drawLip(ctx: CanvasRenderingContext2D, p: Pos, r: number, leather: string, metal: [string, string, string], px: number) {
    const width = 1.1, steps = 8;
    const ring = (radius: number, color: string, line: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1 / px, line);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.stroke();
    };
    for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1), bulge = Math.sin(t * Math.PI);
        ring(r + width * (t - 0.35), mix(mix(leather, "#000000", 0.45), mix(leather, "#c9a27a", 0.32), bulge), width / steps * 1.7);
    }
    ring(r + width * 0.72, metal[2], 0.2);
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

export function drawBall(ctx: CanvasRenderingContext2D, b: number, p: Pos, m: Orientation, px: number, upright: number, scale = 1, numbered = false) {
    const size = Math.max(8, Math.round(2 * BALL_R * px));
    const r = BALL_R * scale;
    ctx.drawImage(ballSprite(b, m, size, upright, numbered), p.x - r, p.y - r, 2 * r, 2 * r);
}

// longueur de la queue : 58 pouces, dessinée en demi-pouces
const CUE_L = 116;

// La queue (en unités de table) : sa pointe à `dist` du centre de la blanche, à l'opposé de la direction visée
export function drawCue(ctx: CanvasRenderingContext2D, cue: CueView) {
    const style = CUE_LOOK;
    ctx.save();
    ctx.globalAlpha = cue.alpha;
    const dx = Math.cos(cue.angle), dy = Math.sin(cue.angle);
    ctx.translate(cue.at.x - dx * cue.dist - dy * cue.side, cue.at.y - dy * cue.dist + dx * cue.side);
    ctx.rotate(cue.angle + Math.PI);
    ctx.scale(INCH / 2, INCH / 2);
    // la queue part le long de x, de la pointe (0) au talon (L), et s'élargit
    const L = CUE_L;
    const width = (x: number) => 0.51 + 0.74 * x / L;
    // un tronçon, ombré comme un cylindre : trois teintes en travers (bord clair, milieu, bord sombre)
    const piece = (from: number, to: number, [edge, middle, far]: readonly [string, string, string]) => {
        const grad = ctx.createLinearGradient(0, -width(to), 0, width(to));
        grad.addColorStop(0, mix(edge, "#000000", 0.3));
        grad.addColorStop(0.16, edge);
        grad.addColorStop(0.4, middle);
        grad.addColorStop(0.72, mix(edge, far, 0.5));
        grad.addColorStop(1, mix(far, "#000000", 0.35));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(from, -width(from));
        ctx.lineTo(to, -width(to));
        ctx.lineTo(to, width(to));
        ctx.lineTo(from, width(from));
        ctx.closePath();
        ctx.fill();
    };
    // ombre portée sur le tapis, vers le bas à droite de la table (décalage ramené dans le repère tourné de la queue) :
    // la queue descend vers sa pointe, l'ombre s'en rapproche
    ctx.save();
    const back = -(cue.angle + Math.PI);
    const ox = 1.4 * Math.cos(back) - 1.8 * Math.sin(back), oy = 1.4 * Math.sin(back) + 1.8 * Math.cos(back);
    for (const [spread, alpha] of [[0.7, 0.1], [0.3, 0.13], [0, 0.16]] as const) {
        ctx.fillStyle = `rgba(0,0,0,${alpha})`;
        ctx.beginPath();
        ctx.moveTo(ox * 0.5, oy * 0.5 - width(0) - spread * 0.4);
        ctx.lineTo(L + ox * 1.7, oy * 1.7 - width(L) - spread);
        ctx.lineTo(L + ox * 1.7, oy * 1.7 + width(L) + spread);
        ctx.lineTo(ox * 0.5, oy * 0.5 + width(0) + spread * 0.4);
        ctx.fill();
    }
    ctx.restore();

    // procédé (arrondi, bleui à la craie), virole et flèche
    ctx.fillStyle = style.tip[1];
    ctx.beginPath();
    ctx.ellipse(0.35, 0, 0.42, width(0) * 0.96, 0, Math.PI / 2, Math.PI * 1.5);
    ctx.fill();
    piece(0.3, 0.95, style.tip);
    piece(0.95, 1.15, [style.joint[0], style.joint[1], style.joint[2]]);
    piece(1.15, 3, style.ferrule);
    piece(3, 74, style.shaft);
    // fil du bois de la flèche
    const random = seeded(1184);
    ctx.lineWidth = 0.07;
    for (let i = 0; i < 16; i++) {
        const x = 4 + random() * 52, v = (random() * 2 - 1) * 0.7;
        ctx.strokeStyle = random() < 0.6 ? "rgba(60,30,5,0.2)" : "rgba(255,255,255,0.16)";
        ctx.beginPath();
        ctx.moveTo(x, v * width(x));
        ctx.lineTo(Math.min(73, x + 8 + random() * 16), v * width(x + 14));
        ctx.stroke();
    }

    // bague de jonction, entre deux filets, puis le talon
    piece(73.6, 76.4, style.joint);
    piece(73.4, 73.8, style.inlay);
    piece(76.4, 113.4, style.butt);
    const first = style.inlays[0]!, final = style.inlays.at(-1)!;
    // flammes : les pointes incrustées qui partent du premier anneau vers la jonction
    const flame = 77;
    for (const [v, color] of [[-0.55, style.inlay[0]], [0.05, style.inlay[1]], [0.62, style.inlay[2]]] as const) {
        const w = width(first);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(flame + (v === 0.05 ? 0 : 1.6), v * width(flame));
        ctx.lineTo(first, (v - 0.24) * w);
        ctx.lineTo(first, (v + 0.24) * w);
        ctx.closePath();
        ctx.fill();
    }
    // poignée en fil tressé, entre le premier et le dernier anneau
    const from = first + 1.2;
    piece(from, final, [mix(style.butt[0], "#000000", 0.45), mix(style.butt[1], "#1a1a1a", 0.5), mix(style.butt[2], "#000000", 0.5)]);
    ctx.lineWidth = 0.12;
    ctx.strokeStyle = "rgba(255,255,255,0.13)";
    for (let x = from + 0.3; x < final; x += 0.42) {
        ctx.beginPath();
        ctx.moveTo(x, -width(x));
        ctx.lineTo(x + 0.25, width(x));
        ctx.stroke();
    }
    // anneaux du talon, chacun entre deux traits sombres
    for (const x of style.inlays) {
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(x - 0.18, -width(x), 1.56, 2 * width(x));
        piece(x, x + 1.2, style.inlay);
    }
    // embout de métal, puis le tampon de caoutchouc arrondi
    piece(113, 113.5, style.inlay);
    piece(113.5, L - 0.6, style.cap);
    ctx.fillStyle = mix(style.cap[2], "#000000", 0.4);
    ctx.beginPath();
    ctx.ellipse(L - 0.6, 0, 0.8, width(L) * 0.94, 0, -Math.PI / 2, Math.PI / 2);
    ctx.fill();

    // vernis : un reflet net et fin tout du long, plus fort sur le talon
    const shine = ctx.createLinearGradient(0, 0, L, 0);
    shine.addColorStop(0, "rgba(255,255,255,0)");
    shine.addColorStop(0.06, "rgba(255,255,255,0.35)");
    shine.addColorStop(0.6, "rgba(255,255,255,0.28)");
    shine.addColorStop(0.68, "rgba(255,255,255,0.55)");
    shine.addColorStop(0.95, "rgba(255,255,255,0.4)");
    shine.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.moveTo(1, -width(1) * 0.52);
    ctx.lineTo(L - 1, -width(L - 1) * 0.52);
    ctx.lineTo(L - 1, -width(L - 1) * 0.34);
    ctx.lineTo(1, -width(1) * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

// queue de la jauge : épaisseur grossie, pour que ses détails se voient en petit
const GAUGE_CUE_WIDEN = 1.7;

// La même queue pour la jauge de puissance : debout, la pointe en haut, sur toute la hauteur du canvas
export function drawGaugeCue(ctx: CanvasRenderingContext2D, width: number, height: number) {
    const scale = height / (CUE_L * INCH / 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(scale * GAUGE_CUE_WIDEN, 0, 0, scale, width / 2, 0);
    drawCue(ctx, {at: {x: 0, y: 0}, angle: -Math.PI / 2, dist: 0, alpha: 1, side: 0});
}

// side : décalage de la pointe vers la droite du joueur (unités de table), pour l'effet latéral
export type CueView = { at: Pos; angle: number; dist: number; alpha: number; side: number };

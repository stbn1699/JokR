import {BALL_R} from "../../../backend/src/utils/billardPhysics.ts";
import type {PoolBalls} from "../../Services/poolStyles.ts";

/**
 * Billes du billard vues de dessus, en 3D : chaque bille a une orientation (rotation 3 × 3, du repère de la bille vers
 * celui de la table : x à droite, y vers le bas, z vers l'œil) qui tourne quand elle roule (sans glisser : un
 * déplacement d fait tourner de d / rayon). La bille est dessinée point par point dans une petite image : rouges (1 à
 * 7) et jaunes (9 à 15) unies, la noire avec une pastille blanche sur chaque pôle et le 8 dessus, ombrage et reflet.
 * Jeux où l'ordre compte (`numbered`) : chaque bille porte son numéro, toujours face à l'œil pour rester lisible.
 * La blanche a deux points, pour la voir tourner elle aussi. Couleurs et reflets : le jeu de billes (`set`, voir
 * Services/poolStyles.ts).
 * Seulement à l'affichage : le jeu (serveur) ne connaît que les positions.
 */

export type Orientation = number[];

export const IDENTITY: Orientation = [1, 0, 0, 0, 1, 0, 0, 0, 1];

type RGB = [number, number, number];
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB;

// Lumière en haut à gauche, un peu de face ; reflet à mi-chemin entre la lumière et l'œil
const L = (() => {
    const v = [-0.35, -0.45, 0.82], l = Math.hypot(...v);
    return v.map(c => c / l) as [number, number, number];
})();
const H = (() => {
    const v = [L[0], L[1], L[2] + 1], l = Math.hypot(...v);
    return v.map(c => c / l) as [number, number, number];
})();

// Pastille du 8 : autour des pôles z du repère de la bille
const NUMBER_COS = 0.84;
// plus large quand toutes les billes sont numérotées
const BIG_NUMBER_COS = 0.76;
const CUE_DOT_COS = 0.975;

/** La bille roule de (dx, dy) sur la table : nouvelle orientation */
export function roll(m: Orientation, dx: number, dy: number): Orientation {
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-9) return m;
    // axe horizontal perpendiculaire au déplacement : le haut de la bille avance dans le sens du mouvement
    const kx = -dy / d, ky = dx / d;
    const a = d / BALL_R, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    const r = [
        c + kx * kx * t, kx * ky * t, ky * s,
        kx * ky * t, c + ky * ky * t, -kx * s,
        -ky * s, kx * s, c,
    ];
    const out = Array<number>(9).fill(0);
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) out[i * 3 + j] = r[i * 3]! * m[j]! + r[i * 3 + 1]! * m[3 + j]! + r[i * 3 + 2]! * m[6 + j]!;
    }
    return orthonormalize(out);
}

// Les erreurs d'arrondi s'accumulent sur des milliers de petites rotations : on remet les colonnes d'équerre
function orthonormalize(m: Orientation): Orientation {
    const col = (j: number) => [m[j]!, m[3 + j]!, m[6 + j]!];
    const norm = (v: number[]) => {
        const l = Math.hypot(...v);
        return v.map(c => c / l);
    };
    const x = norm(col(0));
    let y = col(1);
    const dot = x[0]! * y[0]! + x[1]! * y[1]! + x[2]! * y[2]!;
    y = norm(y.map((c, i) => c - dot * x[i]!));
    const z = [x[1]! * y[2]! - x[2]! * y[1]!, x[2]! * y[0]! - x[0]! * y[2]!, x[0]! * y[1]! - x[1]! * y[0]!];
    return [x[0]!, y[0]!, z[0]!, x[1]!, y[1]!, z[1]!, x[2]!, y[2]!, z[2]!];
}

const sprites = new Map<number, HTMLCanvasElement>();
const images = new WeakMap<HTMLCanvasElement, ImageData>();

/**
 * Image de la bille `b` (orientation `m`), de `size` pixels de côté, dans une image gardée pour chaque bille.
 * `upright` : angle (radians) qui remet les numéros à l'endroit à l'écran (table debout).
 */
export function ballSprite(b: number, m: Orientation, size: number, upright: number, set: PoolBalls, numbered = false): HTMLCanvasElement {
    let canvas = sprites.get(b);
    if (!canvas) {
        canvas = document.createElement("canvas");
        sprites.set(b, canvas);
    }
    if (canvas.width !== size) {
        canvas.width = size;
        canvas.height = size;
    }
    paintBall(canvas, b, m, upright, set, numbered);
    return canvas;
}

/** Dessine la bille `b` du jeu `set` dans tout le canvas (carré) donné */
export function paintBall(canvas: HTMLCanvasElement, b: number, orientation: Orientation, upright: number, set: PoolBalls, numbered = false) {
    const facing = numbered && b !== 0;
    const m = facing ? IDENTITY : orientation;
    const labelled = facing || b === 8;
    const patch = facing ? BIG_NUMBER_COS : NUMBER_COS;
    const size = canvas.width;
    const ctx = canvas.getContext("2d")!;
    let image = images.get(canvas);
    if (!image || image.width !== size) {
        image = ctx.createImageData(size, size);
        images.set(canvas, image);
    }
    const data = image.data;
    const white = rgb(set.white), dot = rgb(set.dot);
    const base = rgb(b === 0 ? set.white : b === 8 ? set.black : b < 8 ? set.red : set.yellow);
    const half = size / 2;
    // contour sombre autour de la bille (environ 1,8 pixel), qui la détache du tapis
    const outline = Math.max(1.8 / half, 0.08);

    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const o = (py * size + px) * 4;
            const nx = (px + 0.5 - half) / half, ny = (py + 0.5 - half) / half;
            const d2 = nx * nx + ny * ny;
            if (d2 >= 1) {
                data[o + 3] = 0;
                continue;
            }
            const nz = Math.sqrt(1 - d2);
            // normale dans le repère de la bille (transposée de l'orientation)
            const bz = m[2]! * nx + m[5]! * ny + m[8]! * nz;
            let color = base;
            if (b === 0) {
                if (Math.abs(bz) > CUE_DOT_COS) color = dot;
            } else if (labelled && Math.abs(bz) > patch) color = white;
            const light = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
            // métal : il reflète la salle (clair en haut, l'horizon, sombre en bas) plus qu'il ne prend la lumière
            const shade = set.metal
                ? (0.3 + 0.45 * light) * (0.6 + 0.55 * Math.max(0, -ny) + 0.35 * Math.exp(-((ny - 0.2) ** 2) * 30))
                : 0.46 + 0.62 * light;
            // reflets : la lampe (net) et la salle (large et doux), plus un peu de lumière rasante sur le bord
            const half_ = Math.max(0, nx * H[0] + ny * H[1] + nz * H[2]);
            const spec = (Math.pow(half_, set.shine) * set.gloss + Math.pow(half_, 6) * 0.14 * set.gloss) * 255;
            const rim = Math.pow(1 - nz, 3) * 0.22;
            const edge = 1 - Math.sqrt(d2);
            // contour : de la couleur de la bille vers le presque noir
            const ink = edge < outline ? 1 - edge / outline : 0;
            const keep = 1 - 0.95 * ink * ink * (3 - 2 * ink);
            for (let c = 0; c < 3; c++) {
                const lit = color[c]! * shade + spec + (255 - color[c]!) * rim * shade;
                data[o + c] = Math.min(255, lit * keep + 8 * (1 - keep));
            }
            // bord adouci sur un pixel
            data[o + 3] = Math.round(255 * Math.min(1, (1 - Math.sqrt(d2)) * half));
        }
    }
    ctx.putImageData(image, 0, 0);

    // le numéro sur les pôles tournés vers l'œil, rétréci quand il part sur le côté
    if (labelled) {
        for (const sign of [1, -1]) {
            const wx = m[2]! * sign, wy = m[5]! * sign, wz = m[8]! * sign;
            if (wz < 0.3) continue;
            ctx.save();
            ctx.translate(half + wx * half, half + wy * half);
            ctx.rotate(upright);
            ctx.scale(wz, 1);
            ctx.fillStyle = set.number;
            ctx.font = `bold ${Math.max(6, size * (facing ? (b > 9 ? 0.42 : 0.52) : 0.3))}px system-ui, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(b), 0, size * 0.02);
            ctx.restore();
        }
    }
}

import {BALL_R} from "../../../backend/src/utils/billardPhysics.ts";
import {BALL_NUMBER, BALL_WHITE, ballColor, CUE_BALL_DOT, TABLE_LOOK} from "./billardLook.ts";

/**
 * Billes du billard vues de dessus, en 3D : chaque bille a une orientation (rotation 3 × 3, du repère de la bille vers
 * celui de la table : x à droite, y vers le bas, z vers l'œil) qui tourne quand elle roule (sans glisser : un
 * déplacement d fait tourner de d / rayon). La bille est dessinée point par point dans une petite image.
 * - Deux groupes suffisent : rouges et jaunes unies ; seule la noire porte son 8.
 * - L'ordre compte (`numbered`) : les vraies billes de billard, pleines (1 à 7) et rayées (9 à 15), numérotées sur
 *   chaque pôle. Une bille arrêtée se tourne doucement pour montrer son numéro (`settle`) : on doit pouvoir le lire.
 * - La blanche a deux points, pour la voir tourner elle aussi.
 * Résine polie : la lampe s'y reflète, le tapis teinte le dessous. L'éclairage ne dépend que de la taille : il est
 * calculé une fois (`lighting`), et une bille immobile n'est pas redessinée. Couleurs : billardLook.ts.
 * Seulement à l'affichage : le jeu (serveur) ne connaît que les positions.
 */

export type Orientation = number[];

export const IDENTITY: Orientation = [1, 0, 0, 0, 1, 0, 0, 0, 1];
// numéro face à l'œil, rayure en travers de l'écran, table debout (un quart de tour)
const FACING_UPRIGHT: Orientation = [0, 1, 0, -1, 0, 0, 0, 0, 1];
export const facing = (vertical: boolean) => vertical ? FACING_UPRIGHT : IDENTITY;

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

// Pastille du numéro : autour des pôles z du repère de la bille
const NUMBER_COS = 0.85;
// demi-largeur de la bande de couleur des rayées (en rayons)
const STRIPE = 0.6;
// en dessous (pixels), un numéro est illisible : la bille reste sans pastille, sa couleur se voit mieux
const MIN_NUMBER_SIZE = 13;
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

// Façons de montrer le même dessin : la bille a un numéro sur chaque pôle, et sa rayure est symétrique
const SAME = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];

/** La bille se tourne d'une part `t` vers `target`, ou vers la position équivalente la plus proche */
export function settle(m: Orientation, target: Orientation, t: number): Orientation {
    if (m === target) return m;
    let best = target, near = -Infinity;
    for (const signs of SAME) {
        const same = target.map((v, i) => v * signs[i % 3]!);
        const close = same.reduce((sum, v, i) => sum + v * m[i]!, 0);
        if (close > near) {
            near = close;
            best = same;
        }
    }
    if (near > 2.999) return target;
    return orthonormalize(m.map((v, i) => v + (best[i]! - v) * t));
}

const sprites = new Map<number, HTMLCanvasElement>();
const images = new WeakMap<HTMLCanvasElement, ImageData>();
// ce que montre l'image de chaque bille (la redessiner seulement si ça change)
type Shown = { m: Orientation; upright: number; numbered: boolean };
const shown = new WeakMap<HTMLCanvasElement, Shown>();

// Éclairage d'une bille de `size` pixels : ombrage, reflets, lumière renvoyée par le tapis, et bord
type Lighting = { shade: Float32Array; spec: Float32Array; bounce: Float32Array; alpha: Float32Array };
const lightings = new Map<number, Lighting>();
const soft = (v: number, half: number, blur: number) => {
    const t = Math.max(0, Math.min(1, (half + blur - Math.abs(v)) / (2 * blur)));
    return t * t * (3 - 2 * t);
};
function lighting(size: number): Lighting {
    const known = lightings.get(size);
    if (known) return known;
    if (lightings.size > 24) lightings.clear();
    const n = size * size, half = size / 2;
    const out: Lighting = {shade: new Float32Array(n), spec: new Float32Array(n), bounce: new Float32Array(n), alpha: new Float32Array(n)};
    const blur = 0.1;
    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const nx = (px + 0.5 - half) / half, ny = (py + 0.5 - half) / half, d2 = nx * nx + ny * ny;
            if (d2 >= 1) continue;
            const o = py * size + px, d = Math.sqrt(d2), nz = Math.sqrt(1 - d2);
            const light = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
            // direction que l'œil voit dans la bille : la lampe (un rectangle net), et la salle au-dessus
            const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1;
            const lamp = rz > 0 ? soft(rx + 0.5, 0.26, blur) * soft(ry + 0.56, 0.11, blur) : 0;
            const halo = Math.pow(Math.max(0, nx * H[0] + ny * H[1] + nz * H[2]), 9);
            const fresnel = Math.pow(1 - nz, 3);
            const contour = 1 - 0.45 * Math.max(0, (d - 0.9) / 0.1) ** 2;
            out.shade[o] = contour * (0.34 + 0.76 * light);
            out.spec[o] = 255 * 0.78 * (lamp * 0.95 + halo * 0.24 + fresnel * 0.16 * Math.max(0, 0.3 - ny));
            out.bounce[o] = 0.4 * Math.pow(1 - nz, 1.5) * Math.max(0, 0.25 + 0.55 * ny + 0.4 * nx);
            out.alpha[o] = 255 * Math.min(1, (1 - d) * half);
        }
    }
    lightings.set(size, out);
    return out;
}

/**
 * Image de la bille `b` (orientation `m`), de `size` pixels de côté, dans une image gardée pour chaque bille.
 * `upright` : angle (radians) qui remet les numéros à l'endroit à l'écran (table debout).
 */
export function ballSprite(b: number, m: Orientation, size: number, upright: number, numbered = false): HTMLCanvasElement {
    let canvas = sprites.get(b);
    if (!canvas) {
        canvas = document.createElement("canvas");
        sprites.set(b, canvas);
    }
    if (canvas.width !== size) {
        canvas.width = size;
        canvas.height = size;
        shown.delete(canvas);
    }
    const was = shown.get(canvas);
    if (was && was.m === m && was.upright === upright && was.numbered === numbered) return canvas;
    paintBall(canvas, b, m, upright, numbered);
    shown.set(canvas, {m, upright, numbered});
    return canvas;
}

/** Dessine la bille `b` dans tout le canvas (carré) donné */
export function paintBall(canvas: HTMLCanvasElement, b: number, m: Orientation, upright: number, numbered = false) {
    const labelled = (b === 8 || (numbered && b !== 0)) && canvas.width >= MIN_NUMBER_SIZE;
    const striped = numbered && b > 8;
    const size = canvas.width;
    const ctx = canvas.getContext("2d")!;
    let image = images.get(canvas);
    if (!image || image.width !== size) {
        image = ctx.createImageData(size, size);
        images.set(canvas, image);
    }
    const data = image.data;
    const white = rgb(BALL_WHITE), base = rgb(ballColor(b, numbered));
    const half = size / 2;
    const {shade, spec, bounce, alpha} = lighting(size);
    const green = rgb(TABLE_LOOK.felt[0]);
    const pole = b === 0 ? CUE_DOT_COS : labelled ? NUMBER_COS : 2, mark = b === 0 ? rgb(CUE_BALL_DOT) : white;
    // bord de la pastille adouci sur un pixel environ
    const blend = (b === 0 ? 0.35 : 0.8) / half;

    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const i = py * size + px, o = i * 4;
            data[o + 3] = alpha[i]!;
            if (alpha[i] === 0) continue;
            const nx = (px + 0.5 - half) / half, ny = (py + 0.5 - half) / half;
            const nz = Math.sqrt(1 - nx * nx - ny * ny);
            // normale dans le repère de la bille (transposée de l'orientation)
            const bz = Math.abs(m[2]! * nx + m[5]! * ny + m[8]! * nz);
            const t = Math.max(0, Math.min(1, (bz - pole) / blend + 0.5));
            // rayée : blanche au-delà de la bande de couleur
            const by = striped ? Math.abs(m[1]! * nx + m[4]! * ny + m[7]! * nz) : 0;
            const w = striped ? Math.max(0, Math.min(1, (by - STRIPE) * half / 1.2 + 0.5)) : 0;
            for (let c = 0; c < 3; c++) {
                const own = base[c]! + (white[c]! - base[c]!) * w;
                const color = own + (mark[c]! - own) * t;
                data[o + c] = Math.min(255, color * shade[i]! + spec[i]! + green[c]! * bounce[i]!);
            }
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
            ctx.fillStyle = BALL_NUMBER;
            ctx.globalAlpha = Math.min(1, (wz - 0.3) * 3);
            ctx.font = `bold ${Math.max(6, size * (b > 9 ? 0.33 : 0.4))}px system-ui, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(b), 0, size * 0.02);
            ctx.restore();
        }
    }
}

import {
    DISC_R, discsOf, FOOT_BALL_R, GOAL_BOTTOM, GOAL_TOP, keeperOf, NET_D, PITCH_L, PITCH_W, type Point, radiusOf, teamOf,
} from "../../../backend/src/utils/footPhysics.ts";
import type {Orientation} from "./billardBalls.ts";

/**
 * Dessin du foot de palets (voir Foot.tsx), dans un canvas et en unités de terrain.
 * - Vue : le terrain est couché, ou debout sur un téléphone. Chacun voit son but à gauche (ou en bas) : pour la place 1,
 *   tout est tourné d'un demi-tour (`flip`). `footTransform` place le contexte, `toView` / `toPitch` convertissent un point.
 * - Équipes : rouge à étoile (place 0), bleue à éclair (place 1). Les filets ont la couleur de l'équipe qui les défend.
 */

// marges autour du terrain : les filets dans la longueur, les panneaux sur les côtés
export const MARGIN_L = NET_D + 4;
export const MARGIN_W = 7;
export const VIEW_LONG = PITCH_L + 2 * MARGIN_L;
export const VIEW_SHORT = PITCH_W + 2 * MARGIN_W;

export const TEAM_COLORS = [
    {light: "#ff8a8f", main: "#ef3340", dark: "#96101f", net: "#ff6b74"},
    {light: "#8cc8ff", main: "#2f80ed", dark: "#123f8c", net: "#5ba8ff"},
] as const;

export type FootView = { vertical: boolean; flip: boolean };

// Direction du terrain à l'écran (radians) : pour garder les emblèmes droits
const turnOf = ({vertical, flip}: FootView) => vertical ? (flip ? Math.PI / 2 : -Math.PI / 2) : flip ? Math.PI : 0;

// Point du terrain → point de la vue (en unités, marges comprises)
export function toView(p: Point, {vertical, flip}: FootView): Point {
    const u = flip ? PITCH_L - p.x : p.x, v = flip ? PITCH_W - p.y : p.y;
    return vertical ? {x: MARGIN_W + v, y: MARGIN_L + PITCH_L - u} : {x: MARGIN_L + u, y: MARGIN_W + v};
}

// Point de la vue → point du terrain
export function toPitch(p: Point, {vertical, flip}: FootView): Point {
    const u = vertical ? MARGIN_L + PITCH_L - p.y : p.x - MARGIN_L, v = vertical ? p.x - MARGIN_W : p.y - MARGIN_W;
    return flip ? {x: PITCH_L - u, y: PITCH_W - v} : {x: u, y: v};
}

export function footTransform(ctx: CanvasRenderingContext2D, scale: number, view: FootView) {
    const o = toView({x: 0, y: 0}, view), x = toView({x: 1, y: 0}, view), y = toView({x: 0, y: 1}, view);
    ctx.setTransform(scale * (x.x - o.x), scale * (x.y - o.y), scale * (y.x - o.x), scale * (y.y - o.y), scale * o.x, scale * o.y);
}

function drawPitch(ctx: CanvasRenderingContext2D) {
    // panneaux autour du terrain
    ctx.fillStyle = "#1b1747";
    ctx.beginPath();
    ctx.roundRect(-MARGIN_L, -MARGIN_W, VIEW_LONG, VIEW_SHORT, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // filets, à la couleur de l'équipe qui les défend
    for (const seat of [0, 1] as const) {
        const x = seat === 0 ? -NET_D : PITCH_L, {net} = TEAM_COLORS[seat];
        ctx.fillStyle = "#0e3b25";
        ctx.fillRect(x, GOAL_TOP, NET_D, GOAL_BOTTOM - GOAL_TOP);
        ctx.strokeStyle = net;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 0.25;
        ctx.beginPath();
        for (let d = 2; d < NET_D; d += 2) {
            ctx.moveTo(x + d, GOAL_TOP);
            ctx.lineTo(x + d, GOAL_BOTTOM);
        }
        for (let y = GOAL_TOP + 2; y < GOAL_BOTTOM; y += 2) {
            ctx.moveTo(x, y);
            ctx.lineTo(x + NET_D, y);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    // pelouse tondue en bandes
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, PITCH_L, PITCH_W);
    ctx.clip();
    const bands = 14, width = PITCH_L / bands;
    for (let i = 0; i < bands; i++) {
        ctx.fillStyle = i % 2 ? "#2e9e57" : "#279150";
        ctx.fillRect(i * width, 0, width + 0.1, PITCH_W);
    }
    // lumière des projecteurs au centre
    const light = ctx.createRadialGradient(PITCH_L / 2, PITCH_W / 2, 10, PITCH_L / 2, PITCH_W / 2, PITCH_L * 0.62);
    light.addColorStop(0, "rgba(255,255,220,0.16)");
    light.addColorStop(1, "rgba(0,15,20,0.3)");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, PITCH_L, PITCH_W);

    // lignes
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 0.7;
    const mid = PITCH_W / 2;
    ctx.beginPath();
    ctx.moveTo(PITCH_L / 2, 0);
    ctx.lineTo(PITCH_L / 2, PITCH_W);
    ctx.moveTo(PITCH_L / 2 + 19, mid);
    ctx.arc(PITCH_L / 2, mid, 19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_L / 2, mid, 1.1, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [0, 1]) {
        const x = (d: number) => side === 0 ? d : PITCH_L - d;
        ctx.strokeRect(Math.min(x(0), x(20)), mid - 29, 20, 58);
        ctx.beginPath();
        const open = Math.acos(6 / 12);
        ctx.arc(x(14), mid, 12, side === 0 ? -open : Math.PI - open, side === 0 ? open : Math.PI + open);
        ctx.stroke();
    }
    ctx.restore();

    // murs, ouverts devant les buts, et poteaux
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const edge = (color: string, w: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        for (const x of [0, PITCH_L]) {
            ctx.beginPath();
            ctx.moveTo(x, GOAL_TOP);
            ctx.lineTo(x, 0);
            ctx.lineTo(PITCH_L / 2, 0);
            ctx.moveTo(x, GOAL_BOTTOM);
            ctx.lineTo(x, PITCH_W);
            ctx.lineTo(PITCH_L / 2, PITCH_W);
            ctx.stroke();
        }
    };
    edge("#0b0f1a", 2);
    edge("#f4f4ff", 1);
    for (const seat of [0, 1] as const) {
        const x = seat === 0 ? 0 : PITCH_L, back = seat === 0 ? -NET_D : PITCH_L + NET_D;
        ctx.strokeStyle = TEAM_COLORS[seat].net;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x, GOAL_TOP);
        ctx.lineTo(back, GOAL_TOP);
        ctx.lineTo(back, GOAL_BOTTOM);
        ctx.lineTo(x, GOAL_BOTTOM);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        for (const y of [GOAL_TOP, GOAL_BOTTOM]) {
            ctx.beginPath();
            ctx.arc(x, y, 1.3, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

// Le terrain vide, dessiné une fois par taille et par sens
let cached: { key: string; image: HTMLCanvasElement } | null = null;
export function pitchImage(width: number, height: number, view: FootView): HTMLCanvasElement {
    const key = `${width}x${height}-${view.vertical}-${view.flip}`;
    if (cached?.key === key) return cached.image;
    const image = document.createElement("canvas");
    image.width = width;
    image.height = height;
    const ctx = image.getContext("2d");
    if (ctx) {
        footTransform(ctx, width / (view.vertical ? VIEW_SHORT : VIEW_LONG), view);
        drawPitch(ctx);
    }
    cached = {key, image};
    return image;
}

// Emblème d'une équipe, centré, dans un cercle de rayon 1
function emblem(ctx: CanvasRenderingContext2D, seat: 0 | 1) {
    ctx.beginPath();
    if (seat === 0) {
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.44 : 1;
            ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
        }
    } else {
        for (const [x, y] of [[0.3, -1], [-0.65, 0.18], [-0.06, 0.18], [-0.3, 1], [0.65, -0.2], [0.06, -0.2]] as const) ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
}

// Un palet ; `halo` : on peut le jouer, `chosen` : c'est celui qu'on tire
export function drawDisc(ctx: CanvasRenderingContext2D, piece: number, at: Point, view: FootView, halo: boolean, chosen = false) {
    const seat = teamOf(piece)!, r = radiusOf(piece), colors = TEAM_COLORS[seat];
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(-turnOf(view));
    if (halo) {
        ctx.strokeStyle = chosen ? "#ffffff" : "#fde68a";
        ctx.lineWidth = chosen ? 1.3 : 0.9;
        ctx.globalAlpha = chosen ? 1 : 0.85;
        ctx.beginPath();
        ctx.arc(0, 0, r + 1.1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.arc(0.5, 1, r, 0, Math.PI * 2);
    ctx.fill();
    // le bord, puis le dessus un peu plus clair
    ctx.fillStyle = colors.dark;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    const top = ctx.createLinearGradient(0, -r, 0, r);
    top.addColorStop(0, colors.light);
    top.addColorStop(0.45, colors.main);
    top.addColorStop(1, colors.main);
    ctx.fillStyle = top;
    ctx.beginPath();
    ctx.arc(0, -0.2, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
    // le gardien porte un anneau blanc
    ctx.strokeStyle = piece === keeperOf(seat) ? "#ffffff" : colors.dark;
    ctx.globalAlpha = piece === keeperOf(seat) ? 0.95 : 0.45;
    ctx.lineWidth = piece === keeperOf(seat) ? 0.9 : 0.5;
    ctx.beginPath();
    ctx.arc(0, -0.2, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.translate(0, -0.2);
    ctx.scale(r * 0.44, r * 0.44);
    emblem(ctx, seat);
    ctx.restore();
}

// Ballon : douze pentagones aux sommets d'un icosaèdre, tournés avec lui quand il roule
const PHI = (1 + Math.sqrt(5)) / 2;
type Vec = [number, number, number];
const norm = (v: Vec): Vec => {
    const l = Math.hypot(...v);
    return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const SPOT = 0.34, SEAM = 0.62;
const PATCHES = [-1, 1].flatMap(a => [-PHI, PHI].flatMap(b => [[0, a, b], [a, b, 0], [b, 0, a]] as Vec[])).map(v => {
    const c = norm(v), e1 = norm(cross(c, Math.abs(c[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), e2 = cross(c, e1);
    const ring = (size: number) => Array.from({length: 5}, (_, i): Vec => {
        const t = i * 2 * Math.PI / 5, k = Math.sin(size), h = Math.cos(size);
        return [0, 1, 2].map(n => c[n]! * h + (e1[n]! * Math.cos(t) + e2[n]! * Math.sin(t)) * k) as Vec;
    });
    return {c, inner: ring(SPOT), outer: ring(SEAM)};
});

export function drawBall(ctx: CanvasRenderingContext2D, at: Point, m: Orientation, view: FootView) {
    const R = FOOT_BALL_R;
    const spin = (v: Vec): Vec => [0, 1, 2].map(i => m[i * 3]! * v[0] + m[i * 3 + 1]! * v[1] + m[i * 3 + 2]! * v[2]) as Vec;
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.save();
    ctx.rotate(-turnOf(view));
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.arc(0.4, 0.8, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#fbfbff";
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (const {c, inner, outer} of PATCHES) {
        if (spin(c)[2] < 0) continue;
        const near = inner.map(spin), far = outer.map(spin);
        ctx.strokeStyle = "rgba(20,24,40,0.55)";
        ctx.lineWidth = 0.28;
        near.forEach((p, i) => {
            ctx.beginPath();
            ctx.moveTo(p[0] * R, p[1] * R);
            ctx.lineTo(far[i]![0] * R, far[i]![1] * R);
            ctx.stroke();
        });
        ctx.fillStyle = "#171b2c";
        ctx.beginPath();
        for (const p of near) ctx.lineTo(p[0] * R, p[1] * R);
        ctx.fill();
    }
    ctx.restore();
    ctx.rotate(-turnOf(view));
    const shade = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
    shade.addColorStop(0, "rgba(255,255,255,0.35)");
    shade.addColorStop(0.6, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(0,0,0,0.4)");
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

// Visée : distance du doigt au palet à pleine puissance. La flèche avance autant que le doigt recule.
export const PULL_MAX = 27;

// vert, jaune puis rouge, comme la jauge du billard
const powerColor = (power: number) => `hsl(${Math.round(145 - 145 * power)} 85% 58%)`;

/** La flèche part à l'opposé du doigt, et atteint le cercle à pleine puissance ; `thumb` : où le doigt tire. */
export function drawAim(ctx: CanvasRenderingContext2D, from: Point, dir: Point, power: number, alpha = 1, thumb = true) {
    if (power <= 0) return;
    const reach = PULL_MAX * power, color = powerColor(power);
    const tip = {x: from.x + dir.x * reach, y: from.y + dir.y * reach};
    const nx = -dir.y, ny = dir.x;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(6,12,28,0.28)";
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.arc(from.x, from.y, PULL_MAX, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (thumb) {
        const back = {x: from.x - dir.x * reach, y: from.y - dir.y * reach};
        ctx.strokeStyle = "rgba(255,255,255,0.55)";
        ctx.lineWidth = 0.7;
        ctx.setLineDash([1.6, 1.4]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(back.x, back.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.beginPath();
        ctx.arc(back.x, back.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
    }
    const head = Math.min(5, reach * 0.6), neck = {x: tip.x - dir.x * head, y: tip.y - dir.y * head};
    for (const [style, grow] of [["#0b0f1a", 0.7], [color, 0]] as const) {
        ctx.strokeStyle = style;
        ctx.fillStyle = style;
        ctx.lineWidth = 2 + grow;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(neck.x, neck.y);
        ctx.stroke();
        ctx.lineWidth = grow * 2;
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(neck.x + nx * head * 0.62, neck.y + ny * head * 0.62);
        ctx.lineTo(neck.x - nx * head * 0.62, neck.y - ny * head * 0.62);
        ctx.closePath();
        ctx.fill();
        if (grow) ctx.stroke();
    }
    ctx.restore();
}

// Palet de la place `seat` touché en `p` (un peu de marge pour le doigt), null : aucun
export function discAt(pieces: Point[], seat: number, p: Point, slack: number): number | null {
    let best: number | null = null, near = Infinity;
    for (const i of discsOf(seat)) {
        const d = Math.hypot(pieces[i]!.x - p.x, pieces[i]!.y - p.y) - radiusOf(i);
        if (d < slack && d < near) {
            near = d;
            best = i;
        }
    }
    return best;
}

export const DISC_SLACK = {mouse: DISC_R * 0.25, touch: DISC_R * 0.9};

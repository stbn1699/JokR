import {loadBillardSamples} from "../../Services/billardSamples.ts";
import {sound} from "../../Services/sound.ts";
import {
    type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore,
} from "react";
import {createPortal} from "react-dom";
import {
    type BillardFoul, type BillardGroup, type BillardMove, type BillardShot, type BillardState, ballsInPlay, billardPlay, canPlaceCue, GROUP_BALLS,
    KITCHEN_X, lowest, mustCall, onEight, targets,
} from "../../../backend/src/utils/billard.ts";
import {
    BALL_R, type Balls, castRay, DT, MAX_SPEED, PLAYBACK, POCKETS, type Pos, SHOT_INTRO_MS, SHOT_OUTRO_MS, simulate, TABLE_H, TABLE_W,
} from "../../../backend/src/utils/billardPhysics.ts";
import type {RoomView} from "../../Services/multi.service.ts";
import Avatar from "../Avatar/Avatar.tsx";
import {shotSounds} from "./billardSounds.ts";
import {facing, IDENTITY, type Orientation, paintBall, roll, settle} from "./billardBalls.ts";
import {type CueView, drawBall, drawCue, drawGaugeCue, drawShadow, RAIL, tableImage, tableTransform, VIEW_H, VIEW_W} from "./billardDraw.ts";
import {ballColor} from "./billardLook.ts";

/**
 * Table de billard d'un salon (jeu de la 8, de la 9 ou à la suite), dessinée dans un canvas.
 * - Réglages (state.rules) : billes numérotées et la prochaine cerclée quand l'ordre compte ; poche à annoncer en la
 *   touchant, ou poche imposée, cerclée sur la table ; aide de visée longue, courte ou absente ; sans effets, pas de
 *   petite blanche.
 * - Rien ne bouge dans la page pendant la partie : en haut les deux joueurs (avatar, manches gagnées, billes de leur
 *   groupe encore sur la table, à qui le tour), au milieu la table entre la jauge de puissance et la molette de visée
 *   fine ; les messages (faute, billes rentrées, groupes) passent par-dessus la table.
 * - Un coup se joue en trois temps : la queue se place, recule et frappe la blanche ; les billes roulent (au ralenti,
 *   positions intermédiaires entre deux images calculées, rotation en 3D, voir billardBalls.ts) et glissent dans les
 *   poches ; puis la table se pose et le tour passe. Le coup de l'adversaire est rejoué à partir du coup gardé par le
 *   serveur (même calcul, même résultat, voir billardPhysics.ts) ; le mien part tout de suite (même calcul en local).
 * - `display` : la partie telle qu'affichée, qui suit `state` une fois l'animation finie (le tour ne passe qu'à la fin).
 * - À son tour : on vise en touchant la table (glisser pour ajuster, molette pour affiner), on tire la jauge de
 *   puissance vers le bas puis on la lâche ; la queue recule avec la jauge. Blanche en main : on la fait glisser.
 * - Œil (en haut à droite) : montre ou cache les lignes de visée ; la queue reste. Choix gardé dans le navigateur.
 * - Effet : la petite blanche au-dessus de la molette montre où la queue frappera ; on la touche pour choisir le point
 *   sur une grande blanche (haut : coulé, bas : rétro, côtés : latéral). La queue se décale du côté de l'effet.
 * - Écran étroit (téléphone en portrait) : la table est debout. La queue est dessinée sur un calque fixe par-dessus la
 *   fenêtre, pour dépasser de la table comme une vraie.
 * - `small` : plateau final de l'écran de résultat (immobile). `onSettled` : la partie est finie et la table posée.
 */

type Props = {
    state: BillardState; onPlay?: (move: BillardMove) => void; small?: boolean; players: string[]; you?: number;
    room?: RoomView; onSettled?: () => void;
};

// table debout : écran en portrait et étroit
const VERTICAL_QUERY = "(orientation: portrait) and (max-width: 700px)";
const subscribeVertical = (onChange: () => void) => {
    const query = window.matchMedia(VERTICAL_QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
};
const useVertical = () => useSyncExternalStore(subscribeVertical, () => window.matchMedia(VERTICAL_QUERY).matches, () => false);

// une image d'animation toutes les 4 étapes de calcul ; durée d'une image à l'écran
const FRAME_EVERY = 4;
const FRAME_MS = FRAME_EVERY * DT * 1000 / PLAYBACK;
// bruit manqué de plus que ça (onglet resté caché) : on ne le joue plus, sinon ils partiraient tous d'un coup au retour
const LATE_MS = 150;
// mon coup : la queue frappe depuis là où je l'ai tirée
const LOCAL_STRIKE_MS = 160;
// une bille glisse dans la poche
const FALL_MS = 320;
// queue : écart au repos, recul à pleine puissance (unités de table)
const CUE_GAP = 1.4;
// Visée fine à la molette (radians par pixel glissé)
const WHEEL_RAD_PER_PX = 0.00015;
const CUE_PULL = 18;
const MIN_POWER = 0.03;
// effet : au centre, décalage latéral de la queue à plein effet, place du point au plus fort sur la blanche dessinée (%)
const CENTER: Pos = {x: 0, y: 0};
const CUE_SIDE = BALL_R * 0.65;
const SPIN_REACH = 38;
// l'effet reste dans le disque de rayon 1
const clampSpin = (p: Pos): Pos => {
    const l = Math.hypot(p.x, p.y);
    return l > 1 ? {x: p.x / l, y: p.y / l} : p;
};

// lignes de visée montrées (choix gardé dans le navigateur)
const LINES_KEY = "jokr:billard:lignes";
const readLines = () => {
    try {
        return localStorage.getItem(LINES_KEY) !== "0";
    } catch {
        return true;
    }
};

const GROUP_LABEL: Record<BillardGroup, string> = {red: "Rouges", yellow: "Jaunes"};
const FOUL_LABEL: Record<BillardFoul, string> = {
    "scratch": "la blanche est tombée",
    "no-hit": "aucune bille touchée",
    "wrong-first": "mauvaise bille touchée en premier",
    "no-rail": "aucune bande touchée après le contact",
};

// noire rentrée sans respecter le réglage
const EIGHT_LOST: Record<BillardState["rules"]["eight"], string> = {
    libre: "", annoncee: "la noire n'est pas tombée dans la poche annoncée", opposee: "la noire n'est pas tombée dans la poche opposée",
    bande1: "la noire n'a pas touché de bande", bande2: "la noire n'a pas touché deux bandes",
};
// poche annoncée : on la choisit en touchant à moins de cette distance de son centre ; rayon du cercle
const POCKET_TOUCH = 8;
const POCKET_RING = 7.7;
// aide de visée courte : longueur montrée depuis la blanche
const SHORT_AIM = 24;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeInOut = (t: number) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
const easeIn = (t: number) => t * t * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const angleTo = (from: Pos, to: Pos) => Math.atan2(to.y - from.y, to.x - from.x);

// Une place libre pour la blanche en main : celle du serveur si elle convient, sinon on cherche
function defaultPlace(s: BillardState): Pos {
    const tries = [s.balls[0], {x: KITCHEN_X - 10, y: TABLE_H / 2}, {x: TABLE_W / 4, y: TABLE_H / 2}];
    for (const p of tries) if (p && canPlaceCue(s.balls, p, s.kitchen)) return p;
    for (let x = BALL_R; x < (s.kitchen ? KITCHEN_X : TABLE_W); x += 3) {
        for (let y = BALL_R; y < TABLE_H; y += 3) if (canPlaceCue(s.balls, {x, y}, s.kitchen)) return {x, y};
    }
    return {x: BALL_R, y: BALL_R};
}

// Visée par défaut : vers la bille à jouer la plus proche de la blanche
function defaultAngle(s: BillardState, cue: Pos | null): number {
    if (!cue) return 0;
    const dist = (p: Pos) => (p.x - cue.x) * (p.x - cue.x) + (p.y - cue.y) * (p.y - cue.y);
    const aims = targets(s, s.turn).map(b => s.balls[b]!).sort((a, b) => dist(a) - dist(b));
    return aims[0] ? angleTo(cue, aims[0]) : 0;
}

// Visée (courte : seulement le début de la ligne) : la ligne jusqu'à la première bille, la bille fantôme, la direction de la bille touchée et celle de la blanche
function drawAim(ctx: CanvasRenderingContext2D, balls: Balls, cue: Pos, angle: number, short: boolean, numbered: boolean) {
    const dir = {x: Math.cos(angle), y: Math.sin(angle)};
    const hit = castRay(balls, cue, dir);
    const cut = short && hit.t > SHORT_AIM;
    const t = cut ? SHORT_AIM : hit.t, ball = short ? null : hit.ball;
    const ghost = {x: cue.x + dir.x * t, y: cue.y + dir.y * t};
    ctx.save();
    ctx.lineCap = "round";
    // la ligne : fine et claire, sur une ombre qui la détache du tapis ; elle s'arrête au bord de la bille fantôme
    const from = {x: cue.x + dir.x * (BALL_R + 0.6), y: cue.y + dir.y * (BALL_R + 0.6)};
    const stop = cut ? t : Math.max(BALL_R + 0.6, t - BALL_R);
    const to = {x: cue.x + dir.x * stop, y: cue.y + dir.y * stop};
    const line = (a: Pos, b: Pos, color: string, width: number) => {
        for (const [style, w] of [["rgba(0,0,0,0.22)", width + 0.35], [color, width]] as const) {
            ctx.strokeStyle = style;
            ctx.lineWidth = w;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
        }
    };
    line(from, to, "rgba(255,255,255,0.85)", 0.28);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 0.3;
    if (!cut) {
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.beginPath();
        ctx.arc(ghost.x, ghost.y, BALL_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
    if (ball !== null) {
        const target = balls[ball]!;
        const nx = (target.x - ghost.x) / (2 * BALL_R), ny = (target.y - ghost.y) / (2 * BALL_R);
        // part de l'élan donnée à la bille touchée : plus le coup est plein, plus la ligne est longue
        const full = Math.max(0, nx * dir.x + ny * dir.y);
        // une flèche de la couleur de la bille (la noire : en blanc)
        const color = ball === 8 ? "#ffffff" : ballColor(ball, numbered);
        const reach = BALL_R + 6 + 22 * full;
        const end = {x: target.x + nx * reach, y: target.y + ny * reach};
        line({x: target.x + nx * (BALL_R + 0.5), y: target.y + ny * (BALL_R + 0.5)}, end, color, 0.5);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(end.x + nx * 1.9, end.y + ny * 1.9);
        ctx.lineTo(end.x - ny * 0.95, end.y + nx * 0.95);
        ctx.lineTo(end.x + ny * 0.95, end.y - nx * 0.95);
        ctx.closePath();
        ctx.fill();
        // la blanche part à angle droit, du côté où elle allait : sa direction sans la part donnée à la bille touchée
        const rx = dir.x - full * nx, ry = dir.y - full * ny, rl = Math.sqrt(rx * rx + ry * ry) || 1;
        const tx = rx / rl, ty = ry / rl;
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.lineWidth = 0.3;
        ctx.beginPath();
        ctx.moveTo(ghost.x, ghost.y);
        ctx.lineTo(ghost.x + tx * (4 + 14 * (1 - full)), ghost.y + ty * (4 + 14 * (1 - full)));
        ctx.stroke();
    }
    ctx.restore();
}

// Poches cerclées : la choisie (ou l'imposée) en plein, les autres au choix en pointillé
function drawPockets(ctx: CanvasRenderingContext2D, chosen: number | null, choosing: boolean) {
    ctx.save();
    POCKETS.forEach((p, i) => {
        if (i !== chosen && !choosing) return;
        ctx.strokeStyle = i === chosen ? "#fbbf24" : "rgba(255,255,255,0.95)";
        ctx.lineWidth = i === chosen ? 1.3 : 0.8;
        ctx.setLineDash(i === chosen ? [] : [1.6, 1.4]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, POCKET_RING, 0, Math.PI * 2);
        ctx.stroke();
    });
    ctx.restore();
}

type Fall = { b: number; from: Pos; to: Pos; t: number };
type Scene = {
    balls: Balls; falls: Fall[]; now: number; kitchen: boolean;
    // la queue, et la place du joueur qui la tient (son style)
    cue: CueView | null;
    // visée (mon tour) ; blanche en main : anneau autour, et à moitié transparente si la place ne convient pas
    aim: { angle: number; short: boolean } | null; ring: boolean; badPlace: boolean;
    // billes numérotées ; bille à toucher en premier ; poches de la noire (choisie ou imposée, et si on choisit)
    numbered: boolean; next: number | null; pocket: number | null; choosing: boolean;
};

// Le coup qu'on anime, et la partie avant et après
type Anim = { shots: number; last: BillardShot; before: BillardState; next: BillardState; local: boolean; pull: number };

const nearestPocket = (p: Pos) => POCKETS.reduce((best, q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < (best.x - p.x) ** 2 + (best.y - p.y) ** 2 ? q : best);

// Bille de la barre des joueurs : la même bille en 3D, de face
function BallIcon({ball, numbered = false}: { ball: number; numbered?: boolean }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const size = Math.max(12, Math.round(el.clientWidth * (window.devicePixelRatio || 1)));
        el.width = size;
        el.height = size;
        paintBall(el, ball, IDENTITY, 0, numbered);
    }, [ball, numbered]);
    return <canvas ref={ref} className="billard-ball-icon" aria-hidden/>;
}

type Seat = { name: string; avatar: string | null; score: number | null; bot: boolean; away: boolean; replaced: boolean };

function PlayerCard({seat, info, state, onTable, active, you}: {
    seat: number; info: Seat; state: BillardState; onTable: (b: number) => boolean; active: boolean; you: boolean;
}) {
    const group = state.groups?.[seat] ?? null;
    const inPlay = ballsInPlay(state.rules);
    const {variant} = state.rules;
    const balls = group ? GROUP_BALLS[group].filter(b => inPlay.includes(b)) : [];
    const left = balls.filter(onTable);
    const atEight = group !== null && left.length === 0;
    // jeu de la 9, à la suite : la prochaine bille à toucher
    const next = inPlay.find(onTable);
    const need = Math.floor(inPlay.length / 2) + 1;
    const label = variant === "suite" ? `${state.score[seat]} billes sur ${need}` : variant === "neuf" ? "Jeu de la 9"
        : group ? `${GROUP_LABEL[group]} : ${atEight ? "à la noire" : `${left.length} sur la table`}` : "Table ouverte";
    return (
        <div className={`billard-card seat-${seat} ${active ? "active" : ""}`}>
            <Avatar seed={info.avatar} fallback={info.name} size={2.6}/>
            <div className="billard-card-main">
                <div className="billard-card-name">
                    <strong>{info.name}</strong>
                    {you && <small>toi</small>}
                    {info.bot && <small>robot</small>}
                    {info.away && <small className="away">{info.replaced ? "un robot joue" : "hors ligne"}</small>}
                    {info.score !== null && <span className="billard-card-score" title="Manches gagnées">{info.score}</span>}
                </div>
                <div className="billard-sockets" aria-label={label}>
                    {variant !== "huit" ? (
                        <>
                            {active && next !== undefined && <span className="billard-socket eight"><BallIcon key={next} ball={next} numbered/></span>}
                            <em>{variant === "suite" ? `${state.score[seat]} / ${need}` : active ? "à toucher" : ""}</em>
                        </>
                    ) : group ? (atEight ? (
                        <>
                            <span className="billard-socket eight"><BallIcon ball={8}/></span>
                            <em>à la noire</em>
                        </>
                    ) : balls.map(b => <span key={b} className="billard-socket">{onTable(b) && <BallIcon ball={b}/>}</span>))
                        : <em>Table ouverte</em>}
                </div>
            </div>
        </div>
    );
}

export default function BillardBoard({state, onPlay, small = false, players, you = -1, room, onSettled}: Props) {
    const canvas = useRef<HTMLCanvasElement>(null);
    // calque de la queue, fixe sur toute la fenêtre
    const cueLayer = useRef<HTMLCanvasElement>(null);
    const vertical = useVertical();
    const [display, setDisplay] = useState(state);
    const [anim, setAnim] = useState<Anim | null>(null);
    // billes tombées pendant le coup en cours (la barre des joueurs les retire tout de suite)
    const [fallen, setFallen] = useState<number[]>([]);
    const [toast, setToast] = useState<{ key: number; text: string; tone: string } | null>(null);
    const latest = useRef(state);
    const orient = useRef<Orientation[]>(Array.from({length: 16}, () => IDENTITY));
    const lastScene = useRef<Scene | null>(null);
    // visée et blanche placée pendant ce coup (`shots`) ; nouveau coup : valeurs par défaut
    const [aim, setAim] = useState<{ shots: number; angle: number } | null>(null);
    const [placed, setPlaced] = useState<{ shots: number; pos: Pos } | null>(null);
    const [power, setPower] = useState(0);
    const drag = useRef<"aim" | "place" | null>(null);
    const powerDrag = useRef<{ y: number; height: number } | null>(null);
    const wheelDrag = useRef<number | null>(null);
    const [wheel, setWheel] = useState(0);
    // effet choisi pour ce coup (`shots`) ; nouveau coup : au centre
    const [spinPick, setSpinPick] = useState<{ shots: number; spin: Pos } | null>(null);
    const [picking, setPicking] = useState(false);
    // poche annoncée pour la noire, pendant ce coup
    const [called, setCalled] = useState<{ shots: number; pocket: number } | null>(null);
    const spinDrag = useRef(false);
    const [lines, setLines] = useState(readLines);
    const toggleLines = () => setLines(on => {
        try {
            localStorage.setItem(LINES_KEY, on ? "0" : "1");
        } catch {
            // navigation privée : le choix vaut pour cette partie
        }
        return !on;
    });

    useEffect(() => {
        latest.current = state;
    }, [state]);

    // La partie affichée suit celle du serveur : un nouveau coup est d'abord animé ; un coup que j'ai déjà joué (en
    // local) attend la réponse du serveur ; une nouvelle partie remplace tout
    if (!anim && state !== display) {
        if (state.shots > display.shots && state.last && !small) {
            setAnim({shots: state.shots, last: state.last, before: display, next: state, local: false, pull: 0});
        } else if (state.shots >= display.shots || state.shots === 0) {
            setDisplay(state);
        }
    }

    const interactive = !!onPlay && !small && !anim && display.shots === state.shots && display.winner === null;
    const start = useMemo(() => display.ballInHand ? defaultPlace(display) : display.balls[0], [display]);
    const cue = display.ballInHand ? (placed?.shots === display.shots ? placed.pos : start) : display.balls[0];
    const angle = aim?.shots === display.shots ? aim.angle : defaultAngle(display, start);
    const spin = spinPick?.shots === display.shots ? spinPick.spin : CENTER;
    const setSpin = (next: Pos) => setSpinPick({shots: display.shots, spin: clampSpin(next)});
    const setAngle = (next: number) => setAim({shots: display.shots, angle: next});
    const setPlace = (pos: Pos) => setPlaced({shots: display.shots, pos});
    const {rules} = display;
    const numbered = rules.variant !== "huit";
    // la noire : poche à annoncer (mon tour), ou poche imposée au joueur dont c'est le tour
    const choosing = interactive && mustCall(display, you);
    const pocket = choosing ? (called?.shots === display.shots ? called.pocket : null)
        : display.winner === null && rules.eight === "opposee" && onEight(display, display.turn) ? display.eightPocket[display.turn] : null;
    // billes pour la visée : la blanche à sa place (en main) ou à la sienne
    const aimBalls = useMemo(() => display.balls.map((b, i) => i === 0 ? cue : b), [display.balls, cue]);

    const paint = useCallback((scene: Scene) => {
        lastScene.current = scene;
        const el = canvas.current;
        const ctx = el?.getContext("2d");
        if (!el || !ctx || el.width === 0) return;
        const scale = el.width / (vertical ? VIEW_H : VIEW_W);
        const upright = vertical ? -Math.PI / 2 : 0;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, el.width, el.height);
        ctx.drawImage(tableImage(el.width, el.height, vertical, scene.kitchen), 0, 0);
        tableTransform(ctx, scale, vertical);

        // billes qui glissent dans une poche : elles rapetissent et s'éteignent
        for (const f of scene.falls) {
            const p = clamp01((scene.now - f.t) / FALL_MS);
            if (p >= 1) continue;
            const e = easeOut(p);
            const at = {x: lerp(f.from.x, f.to.x, e), y: lerp(f.from.y, f.to.y, e)};
            ctx.save();
            ctx.globalAlpha = 1 - p * p;
            drawBall(ctx, f.b, at, orient.current[f.b]!, scale, upright, 1 - 0.45 * e, scene.numbered);
            ctx.fillStyle = `rgba(0,0,0,${0.6 * e})`;
            ctx.beginPath();
            ctx.arc(at.x, at.y, BALL_R * (1 - 0.45 * e), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        if (scene.choosing || scene.pocket !== null) drawPockets(ctx, scene.pocket, scene.choosing);
        scene.balls.forEach(p => p && drawShadow(ctx, p));
        scene.balls.forEach((p, b) => {
            if (!p || b === 0) return;
            drawBall(ctx, b, p, orient.current[b]!, scale, upright, 1, scene.numbered);
            if (b === scene.next) {
                ctx.strokeStyle = "#fbbf24";
                ctx.lineWidth = 0.6;
                ctx.beginPath();
                ctx.arc(p.x, p.y, BALL_R + 1, 0, Math.PI * 2);
                ctx.stroke();
            }
        });
        const white = scene.balls[0];
        if (white) {
            ctx.save();
            if (scene.badPlace) ctx.globalAlpha = 0.5;
            drawBall(ctx, 0, white, orient.current[0]!, scale, upright);
            ctx.restore();
            if (scene.ring) {
                ctx.strokeStyle = "rgba(255,255,255,0.85)";
                ctx.lineWidth = 0.3;
                ctx.setLineDash([0.9, 0.9]);
                ctx.beginPath();
                ctx.arc(white.x, white.y, BALL_R + 1.5, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
            }
            if (scene.aim) drawAim(ctx, scene.balls, white, scene.aim.angle, scene.aim.short, scene.numbered);
        }

        // la queue, sur le calque fixe de la fenêtre
        const layer = cueLayer.current;
        const lctx = layer?.getContext("2d");
        if (!layer || !lctx) return;
        const ratio = window.devicePixelRatio || 1;
        const view = document.documentElement;
        const width = Math.round(view.clientWidth * ratio), height = Math.round(view.clientHeight * ratio);
        if (layer.width !== width || layer.height !== height) {
            layer.width = width;
            layer.height = height;
        }
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.clearRect(0, 0, width, height);
        if (!scene.cue || scene.cue.alpha <= 0) return;
        const rect = el.getBoundingClientRect();
        tableTransform(lctx, rect.width / (vertical ? VIEW_H : VIEW_W) * ratio, vertical, rect.left * ratio, rect.top * ratio);
        drawCue(lctx, scene.cue);
    }, [vertical]);

    // Table au repos (et ma visée)
    useEffect(() => {
        if (anim) return;
        const white = aimBalls[0];
        // billes numérotées, au repos : le numéro bien lisible
        if (numbered) orient.current = orient.current.map((m, b) => b === 0 ? m : facing(vertical));
        paint({
            balls: interactive ? aimBalls : display.balls, falls: [], now: 0, kitchen: display.kitchen,
            cue: interactive && white ? {at: white, angle, dist: BALL_R + CUE_GAP + power * CUE_PULL, alpha: 1, side: spin.x * CUE_SIDE} : null,
            aim: interactive && lines && rules.aim !== "aucune" ? {angle, short: rules.aim === "courte"} : null,
            ring: interactive && display.ballInHand,
            numbered, next: numbered && display.winner === null ? lowest(display.balls) : null, pocket, choosing,
            badPlace: interactive && display.ballInHand && !!white && !canPlaceCue(display.balls, white, display.kitchen),
        });
    }, [anim, aimBalls, angle, choosing, display, interactive, lines, numbered, paint, pocket, power, rules.aim, spin.x, vertical]);

    // Taille du canvas : la taille affichée, à la résolution de l'écran ; le calque suit défilement et fenêtre
    useEffect(() => {
        const el = canvas.current;
        if (!el) return;
        const repaint = () => lastScene.current && paint(lastScene.current);
        // taille exacte en pixels de l'écran (sinon la table est étirée d'une fraction de pixel, donc floue)
        const resize = (entry?: ResizeObserverEntry) => {
            const ratio = window.devicePixelRatio || 1;
            const rect = el.getBoundingClientRect();
            // la taille donnée par le navigateur, si elle tombe bien sur la densité de l'écran (pas toujours le cas
            // quand la page est zoomée ou émulée)
            const device = entry?.devicePixelContentBoxSize?.[0];
            const exact = device && Math.abs(device.inlineSize - rect.width * ratio) <= 1 ? device : null;
            const width = exact ? exact.inlineSize : Math.round(rect.width * ratio);
            const height = exact ? exact.blockSize : Math.round(rect.height * ratio);
            if (el.width !== width || el.height !== height) {
                el.width = width;
                el.height = height;
            }
            repaint();
        };
        const observer = new ResizeObserver(entries => resize(entries[0]));
        try {
            observer.observe(el, {box: "device-pixel-content-box"});
        } catch {
            observer.observe(el);
        }
        resize();
        window.addEventListener("scroll", repaint, {passive: true});
        window.addEventListener("resize", repaint);
        return () => {
            observer.disconnect();
            window.removeEventListener("scroll", repaint);
            window.removeEventListener("resize", repaint);
        };
    }, [paint]);

    useEffect(loadBillardSamples, []);

    // Animation d'un coup : la queue, les billes, la table qui se pose
    useEffect(() => {
        if (!anim) return;
        const {last, before} = anim;
        const {frames, noises} = simulate(last.from, last.dir, last.speed, FRAME_EVERY, last.spin);
        const side = (last.spin?.x ?? 0) * CUE_SIDE;
        const angleShot = Math.atan2(last.dir.y, last.dir.x);
        const pull = BALL_R + CUE_GAP + (anim.local ? anim.pull : last.speed / MAX_SPEED) * CUE_PULL;
        const intro = anim.local ? LOCAL_STRIKE_MS : SHOT_INTRO_MS;
        const rollMs = (frames.length - 1) * FRAME_MS;
        // blanche placée par l'adversaire : elle glisse jusqu'à sa place pendant que la queue arrive
        const placedFrom = before.balls[0] ?? null;
        const falls: Fall[] = [];
        // sons : la queue frappe, les billes s'entrechoquent, touchent la bande ou tombent
        const heardShot = shotSounds(noises, before.shots === 0);
        let heard = 0;
        let struck = false;
        let shown: Balls = last.from;
        let gone: number[] = [];
        let t0 = -1, previous = -1;
        let raf = 0;

        const cueAt = (t: number): CueView | null => {
            const at = last.from[0]!;
            if (t < intro) {
                if (anim.local) return {at, angle: angleShot, dist: lerp(pull, BALL_R, easeIn(clamp01(t / intro))), alpha: 1, side};
                const rest = BALL_R + CUE_GAP;
                const dist = t < 320 ? rest
                    : t < 720 ? lerp(rest, pull, easeInOut((t - 320) / 400))
                        : t < 810 ? pull
                            : lerp(pull, BALL_R, easeIn(clamp01((t - 810) / (intro - 810))));
                return {at, angle: angleShot, dist, alpha: clamp01(t / 260), side};
            }
            const after = t - intro;
            if (after > 420) return null;
            return {at, angle: angleShot, dist: BALL_R - 1.8 * easeOut(clamp01(after / 140)), alpha: 1 - clamp01(after / 420), side};
        };

        const tick = (now: number) => {
            if (t0 < 0) t0 = previous = now;
            const t = now - t0;
            let balls: Balls;
            if (t < intro) {
                balls = last.from;
                if (!anim.local && placedFrom) {
                    const target = last.from[0]!;
                    const e = easeInOut(clamp01(t / 420));
                    balls = last.from.map((p, b) => b === 0 ? {x: lerp(placedFrom.x, target.x, e), y: lerp(placedFrom.y, target.y, e)} : p);
                }
            } else {
                if (!struck) {
                    struck = true;
                    if (t - intro < LATE_MS) sound.game("cue", last.speed / MAX_SPEED);
                }
                const f = Math.min(frames.length - 1, (t - intro) / FRAME_MS);
                while (heard < heardShot.length && heardShot[heard]!.step <= f * FRAME_EVERY) {
                    const {event, step, force} = heardShot[heard++]!;
                    if ((f - step / FRAME_EVERY) * FRAME_MS < LATE_MS) sound.game(event, force);
                }
                const i = Math.max(0, Math.min(frames.length - 2, Math.floor(f)));
                const a = f - i, from = frames[i]!, to = frames[i + 1] ?? from;
                balls = from.map((p, b) => {
                    const q = to[b];
                    if (p && q) return {x: p.x + (q.x - p.x) * a, y: p.y + (q.y - p.y) * a};
                    // tombée entre deux images : elle reste à sa place jusqu'à la suivante
                    return a >= 1 ? q ?? null : p;
                });
                // rotation des billes qui roulent ; celles qui disparaissent glissent dans la poche
                const turnBack = 1 - Math.exp(-(now - previous) / 90);
                balls.forEach((p, b) => {
                    const q = shown[b];
                    if (p && q) {
                        const still = Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < 1e-3;
                        // arrêtée : une bille numérotée se tourne pour montrer son numéro
                        orient.current[b] = !still ? roll(orient.current[b]!, p.x - q.x, p.y - q.y)
                            : numbered && b !== 0 ? settle(orient.current[b]!, facing(vertical), turnBack) : orient.current[b]!;
                    }
                    if (!p && q) {
                        falls.push({b, from: q, to: nearestPocket(q), t: now});
                        gone = [...gone, b];
                        setFallen(gone);
                    }
                });
                shown = balls;
            }
            previous = now;
            paint({balls, falls, now, kitchen: false, cue: cueAt(t), aim: null, ring: false, badPlace: false,
                numbered: before.rules.variant !== "huit", next: null, pocket: null, choosing: false});
            if (t < intro + rollMs + SHOT_OUTRO_MS) {
                raf = requestAnimationFrame(tick);
                return;
            }
            // fin : la partie affichée rattrape le serveur, le message du coup s'affiche
            const fresh = latest.current.shots === anim.shots ? latest.current : anim.next;
            const message = shotMessage(before, fresh, players, you);
            if (message) setToast({key: anim.shots, ...message});
            setFallen([]);
            setDisplay(fresh);
            setAnim(null);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- un coup s'anime une fois, avec les noms du moment
    }, [anim, paint]);

    // Partie finie et table posée : on laisse voir la table un instant
    const finished = !anim && display.winner !== null && display.shots === state.shots;
    const settled = useRef(onSettled);
    useEffect(() => {
        settled.current = onSettled;
    }, [onSettled]);
    useEffect(() => {
        if (!finished) return;
        const timer = setTimeout(() => settled.current?.(), 3000);
        return () => clearTimeout(timer);
    }, [finished]);

    const toTable = (e: ReactPointerEvent<HTMLCanvasElement>): Pos => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (vertical) {
            const u = (e.clientX - rect.left) / rect.width * VIEW_H, v = (e.clientY - rect.top) / rect.height * VIEW_W;
            return {x: v - RAIL, y: RAIL + TABLE_H - u};
        }
        return {x: (e.clientX - rect.left) / rect.width * VIEW_W - RAIL, y: (e.clientY - rect.top) / rect.height * VIEW_H - RAIL};
    };

    const pointerAt = (p: Pos) => {
        if (drag.current === "place") {
            const max = display.kitchen ? KITCHEN_X : TABLE_W - BALL_R;
            const next = {x: Math.min(max, Math.max(BALL_R, p.x)), y: Math.min(TABLE_H - BALL_R, Math.max(BALL_R, p.y))};
            if (canPlaceCue(display.balls, next, display.kitchen)) setPlace(next);
        } else if (drag.current === "aim" && cue) {
            if ((p.x - cue.x) ** 2 + (p.y - cue.y) ** 2 > 1) setAngle(angleTo(cue, p));
        }
    };

    const onTablePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (!interactive || !cue) return;
        const p = toTable(e);
        const near = choosing ? POCKETS.findIndex(q => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < POCKET_TOUCH ** 2) : -1;
        if (near >= 0) {
            setCalled({shots: display.shots, pocket: near});
            return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = display.ballInHand && (p.x - cue.x) ** 2 + (p.y - cue.y) ** 2 < (BALL_R * 2.5) ** 2 ? "place" : "aim";
        pointerAt(p);
    };

    const shoot = (strength: number) => {
        setPower(0);
        if (!interactive || !cue || strength < MIN_POWER) return;
        if (display.ballInHand && !canPlaceCue(display.balls, cue, display.kitchen)) return;
        if (choosing && pocket === null) {
            setToast({key: -1 - display.shots, text: "Touche d'abord la poche où tu vas rentrer la noire", tone: "foul"});
            return;
        }
        const move: BillardMove = {
            dir: {x: Math.cos(angle), y: Math.sin(angle)}, power: Math.min(1, strength),
            ...(display.ballInHand ? {place: cue} : {}), ...(spin.x !== 0 || spin.y !== 0 ? {spin} : {}),
            ...(choosing && pocket !== null ? {pocket} : {}),
        };
        setPicking(false);
        // même calcul que le serveur : le coup part tout de suite
        const next = billardPlay(display, you, move);
        if (!next?.last) return;
        setAnim({shots: next.shots, last: next.last, before: display, next, local: true, pull: strength});
        onPlay!(move);
    };

    // Jauge de puissance : on tire vers le bas, on lâche pour tirer (revenir en haut : annule)
    const onPowerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!interactive) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        powerDrag.current = {y: e.clientY, height: e.currentTarget.clientHeight};
    };
    const onPowerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        const d = powerDrag.current;
        if (d) setPower(clamp01((e.clientY - d.y) / (d.height * 0.8)));
    };
    const onPowerUp = () => {
        if (!powerDrag.current) return;
        powerDrag.current = null;
        shoot(power);
    };
    const onPowerKey = (e: ReactKeyboardEvent) => {
        if (!interactive) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setPower(p => clamp01(p + (e.key === "ArrowDown" ? 0.05 : -0.05)));
        } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            shoot(power);
        }
    };

    // Molette de visée fine : un pixel de molette, un tout petit angle (100 pixels ≈ 0,9°), pour viser au plus juste
    const turn = (pixels: number) => {
        setAngle(angle + pixels * WHEEL_RAD_PER_PX);
        setWheel(w => w + pixels);
    };
    const onWheelDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!interactive) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        wheelDrag.current = e.clientY;
    };
    const onWheelMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        const from = wheelDrag.current;
        if (from === null) return;
        const at = e.clientY;
        turn(at - from);
        wheelDrag.current = at;
    };
    const onWheelKey = (e: ReactKeyboardEvent) => {
        if (!interactive) return;
        const step = e.shiftKey ? 10 : 2;
        if (e.key === "ArrowDown" || e.key === "ArrowRight") turn(step);
        else if (e.key === "ArrowUp" || e.key === "ArrowLeft") turn(-step);
        else return;
        e.preventDefault();
    };

    // Effet : point choisi sur la grande blanche (y vers le haut), ou aux flèches
    const spinAt = (e: ReactPointerEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const reach = rect.width * SPIN_REACH / 100;
        setSpin({x: (e.clientX - rect.left - rect.width / 2) / reach, y: -(e.clientY - rect.top - rect.height / 2) / reach});
    };
    const onSpinKey = (e: ReactKeyboardEvent) => {
        if (!interactive) return;
        const moves: Record<string, Pos> = {ArrowUp: {x: 0, y: 0.25}, ArrowDown: {x: 0, y: -0.25}, ArrowLeft: {x: -0.25, y: 0}, ArrowRight: {x: 0.25, y: 0}};
        const d = moves[e.key];
        if (!d) return;
        e.preventDefault();
        setSpin({x: spin.x + d.x, y: spin.y + d.y});
    };

    const table = (
        <canvas ref={canvas} className={`billard-table ${interactive ? "interactive" : ""} ${vertical ? "vertical" : ""}`} role="img"
                aria-label="Table de billard" onPointerDown={onTablePointerDown}
                onPointerMove={e => drag.current && pointerAt(toTable(e))}
                onPointerUp={() => drag.current = null} onPointerCancel={() => drag.current = null}/>
    );
    if (small) return <div className="billard small">{table}</div>;

    const seatInfo = (seat: number): Seat => {
        const member = room?.members.find(m => m.id === room.seats[seat]);
        return {
            name: member?.name ?? players[seat] ?? "?", avatar: member?.avatar ?? null,
            score: member && room ? room.scores[member.id] ?? 0 : null, bot: member?.bot != null, away: !!member && !member.online, replaced: !!member?.replaced,
        };
    };
    const onTable = (b: number) => display.balls[b] !== null && !fallen.includes(b);
    const shooter = anim ? anim.last.seat : null;
    const status = display.winner !== null ? (display.winner === you ? "Tu as gagné !" : `${seatInfo(display.winner).name} a gagné`)
        : shooter !== null ? (shooter === you ? "Ton coup…" : `${seatInfo(shooter).name} tire…`)
            : display.turn === you ? "À toi de jouer" : `Au tour de ${seatInfo(display.turn).name}`;
    const hint = !interactive ? null
        : display.ballInHand ? (display.kitchen ? display.breakShot ? "Casse : place la blanche derrière la ligne" : "Place la blanche derrière la ligne" : "Blanche en main : fais-la glisser")
            : choosing && pocket === null ? "Touche la poche où ira la noire"
            : onEight(display, you) && EIGHT_HINT[rules.eight] ? EIGHT_HINT[rules.eight]
            : display.extra ? "Deux coups : tu peux manquer une fois"
            : spin.x !== 0 || spin.y !== 0 ? `Effet : ${spinLabel(spin)}` : "Vise sur la table, tire la jauge vers le bas";
    const watchers = room?.members.filter(m => m.seat === null) ?? [];

    return (
        <div className="billard">
            {createPortal(<canvas ref={cueLayer} className="billard-cue-layer" aria-hidden/>, document.body)}
            <div className="billard-hud">
                <PlayerCard seat={0} info={seatInfo(0)} state={display} onTable={onTable} you={you === 0}
                            active={display.winner === null && (shooter ?? display.turn) === 0}/>
                <div className="billard-status">
                    <p className={`billard-turn ${interactive ? "mine" : ""}`} aria-live="polite">{status}</p>
                    <p className="billard-hint">
                        {hint ?? (you < 0 ? "Tu regardes la partie" : watchers.length > 0 ? `${watchers.length} spectateur${watchers.length > 1 ? "s" : ""}` : "")}
                    </p>
                </div>
                <PlayerCard seat={1} info={seatInfo(1)} state={display} onTable={onTable} you={you === 1}
                            active={display.winner === null && (shooter ?? display.turn) === 1}/>
            </div>
            <div className={`billard-stage ${vertical ? "vertical" : ""}`}>
                <div className={`billard-power ${interactive ? "" : "off"}`} role="slider" tabIndex={interactive ? 0 : -1}
                     aria-label="Puissance : tire vers le bas puis lâche pour jouer" aria-valuemin={0} aria-valuemax={100}
                     aria-valuenow={Math.round(power * 100)} aria-disabled={!interactive}
                     onPointerDown={onPowerDown} onPointerMove={onPowerMove} onPointerUp={onPowerUp}
                     onPointerCancel={() => {
                         powerDrag.current = null;
                         setPower(0);
                     }} onKeyDown={onPowerKey} style={{"--power": power} as CSSProperties}>
                    <div className="billard-power-fill"/>
                    <GaugeCue/>
                    <span className="billard-power-value">{power > 0 ? Math.round(power * 100) : ""}</span>
                </div>
                <div className="billard-felt">
                    {table}
                    {toast && <p key={toast.key} className={`billard-toast ${toast.tone}`} role="status">{toast.text}</p>}
                    {picking && interactive && (
                        <div className="billard-spin-picker" onPointerDown={e => e.target === e.currentTarget && setPicking(false)}>
                            <div className="billard-spin-panel">
                                <div className="billard-spin-ball big" role="slider" aria-label="Effet" aria-valuetext={spinLabel(spin)}
                                     tabIndex={0} onKeyDown={onSpinKey}
                                     onPointerDown={e => {
                                         e.currentTarget.setPointerCapture(e.pointerId);
                                         spinDrag.current = true;
                                         spinAt(e);
                                     }}
                                     onPointerMove={e => spinDrag.current && spinAt(e)}
                                     onPointerUp={() => spinDrag.current = false} onPointerCancel={() => spinDrag.current = false}>
                                    <SpinDot spin={spin}/>
                                </div>
                                <p>{spinLabel(spin)}</p>
                                <small>Haut : coulé · bas : rétro · côtés : latéral</small>
                                <div className="billard-spin-actions">
                                    <button type="button" className="multi-btn small" onClick={() => setSpin(CENTER)}>Au centre</button>
                                    <button type="button" className="multi-btn small primary" onClick={() => setPicking(false)}>OK</button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
                <div className="billard-side">
                    {rules.aim !== "aucune" && <button type="button" className={`billard-eye ${lines ? "" : "hidden"}`} aria-pressed={lines}
                            aria-label={lines ? "Cacher les lignes de visée" : "Montrer les lignes de visée"}
                            title={lines ? "Cacher les lignes de visée" : "Montrer les lignes de visée"} onClick={toggleLines}>
                        <svg viewBox="0 0 24 24" aria-hidden>
                            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/>
                            <circle cx="12" cy="12" r="3"/>
                            {!lines && <path d="M4 4l16 16"/>}
                        </svg>
                    </button>}
                    {rules.spin === "oui" && <button type="button" className={`billard-spin-ball ${interactive ? "" : "off"}`} disabled={!interactive}
                            aria-label={`Effet : ${spinLabel(spin)} (choisir)`} title="Effet" onClick={() => setPicking(p => !p)}
                            onKeyDown={onSpinKey}>
                        <SpinDot spin={spin}/>
                    </button>}
                <div className={`billard-wheel ${interactive ? "" : "off"}`} role="slider" tabIndex={interactive ? 0 : -1}
                     aria-label="Visée fine : fais tourner la molette" aria-valuenow={Math.round(angle * 180 / Math.PI)} aria-disabled={!interactive}
                     style={{backgroundPosition: `0 ${wheel}px`}}
                     onPointerDown={onWheelDown} onPointerMove={onWheelMove}
                     onPointerUp={() => wheelDrag.current = null} onPointerCancel={() => wheelDrag.current = null} onKeyDown={onWheelKey}/>
                </div>
            </div>
        </div>
    );
}

// La queue de la jauge : le même dessin que celle de la table, refait seulement quand sa taille change
function GaugeCue() {
    const canvas = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const el = canvas.current;
        if (!el) return;
        const draw = () => {
            const ratio = window.devicePixelRatio || 1;
            el.width = Math.round(el.clientWidth * ratio);
            el.height = Math.round(el.clientHeight * ratio);
            const ctx = el.getContext("2d");
            if (ctx && el.height > 0) drawGaugeCue(ctx, el.width, el.height);
        };
        const observer = new ResizeObserver(draw);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    return <canvas ref={canvas} className="billard-power-cue" aria-hidden/>;
}

// Rappel quand on joue la noire
const EIGHT_HINT: Record<BillardState["rules"]["eight"], string> = {
    libre: "", annoncee: "La noire dans la poche annoncée", opposee: "La noire dans la poche cerclée",
    bande1: "La noire doit d'abord toucher une bande", bande2: "La noire doit toucher deux bandes",
};

// Point de frappe sur la blanche (au plus fort, il reste à l'intérieur de la bille dessinée)
function SpinDot({spin}: { spin: Pos }) {
    return <span className="billard-spin-dot" style={{left: `${50 + spin.x * SPIN_REACH}%`, top: `${50 - spin.y * SPIN_REACH}%`}}/>;
}

function spinLabel(spin: Pos): string {
    const vertical = spin.y > 0.15 ? "coulé" : spin.y < -0.15 ? "rétro" : "";
    const side = spin.x > 0.15 ? "à droite" : spin.x < -0.15 ? "à gauche" : "";
    return vertical && side ? `${vertical}, ${side}` : vertical || (side ? `latéral ${side}` : "au centre");
}

// Message après un coup : victoire, faute, groupes attribués, billes rentrées
function shotMessage(before: BillardState, after: BillardState, players: string[], you: number): { text: string; tone: string } | null {
    const last = after.last;
    if (!last) return null;
    const name = (seat: number) => players[seat] ?? "?";
    if (after.winner !== null && after.winner !== last.seat) {
        // perdu sur la noire : pourquoi
        const why = before.breakShot ? "la noire est tombée à la casse" : !onEight(before, last.seat) ? "la noire est tombée trop tôt"
            : last.foul ? `la noire est tombée avec une faute, ${FOUL_LABEL[last.foul]}` : EIGHT_LOST[before.rules.eight];
        return {text: `${after.winner === you ? "Tu gagnes" : `${name(after.winner)} gagne`} : ${why}`, tone: "win"};
    }
    if (after.winner !== null) return {text: after.winner === you ? "Tu gagnes la partie !" : `${name(after.winner)} gagne la partie !`, tone: "win"};
    if (last.foul) {
        const next = after.turn === you ? "pour toi" : `pour ${name(after.turn)}`;
        const gift = after.extra ? "Deux coups" : after.kitchen ? "Blanche derrière la ligne" : "Blanche en main";
        return {text: `Faute : ${FOUL_LABEL[last.foul]}. ${gift} ${next}`, tone: "foul"};
    }
    if (!before.groups && after.groups) {
        const group = GROUP_LABEL[after.groups[last.seat]!].toLowerCase();
        return {text: last.seat === you ? `Tu joues les ${group}` : `${name(last.seat)} joue les ${group}`, tone: "good"};
    }
    const potted = last.pocketed.filter(b => b !== 0);
    if (potted.length === 0) {
        return before.extra && after.turn === last.seat ? {text: last.seat === you ? "Encore un coup pour toi" : `Encore un coup pour ${name(last.seat)}`, tone: "good"} : null;
    }
    if (before.rules.variant !== "huit") {
        // à la suite, une bille rentrée hors de son tour est revenue sur la table
        const names = (balls: number[]) => balls.map(b => `la ${b}`).join(" et ");
        const kept = potted.filter(b => !after.balls[b]), back = potted.filter(b => after.balls[b]);
        const returned = back.length ? `${names(back)} revien${back.length > 1 ? "nent" : "t"} sur la table` : "";
        if (kept.length === 0) return {text: `Pas dans l'ordre : ${returned}`, tone: "foul"};
        return {text: `${last.seat === you ? "Tu rentres" : `${name(last.seat)} rentre`} ${names(kept)}${returned && `, ${returned}`}`, tone: "good"};
    }
    const count = (n: number, color: string) => n === 0 ? [] : [n === 1 ? `une ${color}` : `${n} ${color}s`];
    const reds = potted.filter(b => b < 8).length, yellows = potted.filter(b => b > 8).length;
    const list = [...count(reds, "rouge"), ...count(yellows, "jaune"), ...(potted.includes(8) ? ["la noire"] : [])].join(" et ");
    return {text: last.seat === you ? `Tu rentres ${list}` : `${name(last.seat)} rentre ${list}`, tone: "good"};
}

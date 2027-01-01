import "./Foot.scss";
import {
    type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState, useSyncExternalStore,
} from "react";
import {
    DEFAULT_FORMATIONS, FOOT_MIN_POWER, type FootMove, footPlay, type FootShot, type FootState, footTurnMs, type Formation, type FormationChoice,
    FORMATIONS, formationSpots,
} from "../../../backend/src/utils/foot.ts";
import {
    discsOf, FOOT_DT, FOOT_GOAL_MS, FOOT_INTRO_MS, FOOT_MAX_SPEED, FOOT_OUTRO_MS, type FootNoise, PITCH_L, PITCH_W, type Pieces, type Point, simulateFoot,
} from "../../../backend/src/utils/footPhysics.ts";
import type {RoomView} from "../../Services/multi.service.ts";
import {sound} from "../../Services/sound.ts";
import Avatar from "../Avatar/Avatar.tsx";
import {IDENTITY, type Orientation, roll} from "./billardBalls.ts";
import {
    DISC_SLACK, discAt, drawAim, drawBall, drawDisc, type FootView, footTransform, pitchImage, PULL_MAX, TEAM_COLORS, toPitch, toView, VIEW_LONG, VIEW_SHORT,
} from "./footDraw.ts";

/**
 * Foot de palets d'un salon, dessiné dans un canvas (footDraw.ts). Règles : backend/src/utils/foot.ts.
 * - D'abord les formations : chacun choisit la sienne pour attaquer et pour défendre (retenues dans le navigateur).
 * - À son tour : on tire un de ses palets en arrière, puis on lâche. La flèche avance autant que le doigt recule, et
 *   atteint le cercle à pleine puissance. Un palet touché reste choisi : on peut alors tirer depuis n'importe où sur le
 *   terrain (pratique près d'un bord). Clavier : 1 à 6 choisit le palet, les flèches visent, Entrée tire.
 * - Chacun voit son but à gauche, ou en bas quand le terrain est debout (téléphone en portrait).
 * - Un tir est rejoué à partir de ce que garde le serveur (même calcul, même résultat) ; le mien part tout de suite.
 *   `display` : la partie telle qu'affichée, qui suit `state` une fois l'animation finie.
 * - `small` : plateau final de l'écran de résultat (immobile). `onSettled` : la partie est finie et les palets posés.
 */

type Props = {
    // rend false si le serveur a refusé le coup (temps écoulé juste avant)
    state: FootState; onPlay?: (move: FootMove) => void | Promise<boolean>; small?: boolean; players: string[]; you?: number;
    room?: RoomView; onSettled?: () => void;
};

const VERTICAL_QUERY = "(orientation: portrait) and (max-width: 700px)";
const subscribeVertical = (onChange: () => void) => {
    const query = window.matchMedia(VERTICAL_QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
};
const useVertical = () => useSyncExternalStore(subscribeVertical, () => window.matchMedia(VERTICAL_QUERY).matches, () => false);

// une image d'animation toutes les 4 étapes de calcul
const FRAME_EVERY = 4;
const FRAME_MS = FRAME_EVERY * FOOT_DT * 1000;
// bruit manqué de plus que ça (onglet resté caché) : on ne le joue plus
const LATE_MS = 150;
// en dessous, lâcher annule le tir (le palet reste choisi)
const CANCEL_POWER = 0.12;

const FORMATION_KEY = "jokr:foot:formations";
function savedFormations(): FormationChoice {
    try {
        const saved = JSON.parse(localStorage.getItem(FORMATION_KEY) ?? "null") as Partial<FormationChoice> | null;
        if (saved && FORMATIONS.includes(saved.attack!) && FORMATIONS.includes(saved.defence!)) return {attack: saved.attack!, defence: saved.defence!};
    } catch {
        // rien de retenu
    }
    return DEFAULT_FORMATIONS;
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Visée en cours : le palet, et le doigt par rapport à lui (il tire à l'opposé)
type Aim = { key: string; piece: number; pull: Point };
type Scene = { pieces: Pieces; playable: number; chosen: number | null; aim: { from: Point; dir: Point; power: number; alpha: number; thumb: boolean } | null };
type Anim = { shots: number; last: FootShot; next: FootState; local: boolean };

const aimOf = (pull: Point): { dir: Point; power: number } => {
    const l = Math.hypot(pull.x, pull.y);
    return l === 0 ? {dir: {x: 1, y: 0}, power: 0} : {dir: {x: -pull.x / l, y: -pull.y / l}, power: Math.min(1, l / PULL_MAX)};
};

// Son d'un bruit du tir, d'après sa vitesse ; les tout petits chocs ne s'entendent pas
function playNoise({kind, speed}: FootNoise) {
    if (kind === "goal") return sound.game("footGoal");
    const force = Math.min(1, (speed / FOOT_MAX_SPEED) ** 0.7);
    if (force > 0.06) sound.game(kind === "kick" ? "footKick" : kind === "clash" ? "footClash" : "footWall", force);
}

export default function FootBoard({state, onPlay, small = false, players, you = -1, room, onSettled}: Props) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const vertical = useVertical();
    const [display, setDisplay] = useState(state);
    const [anim, setAnim] = useState<Anim | null>(null);
    // but déjà marqué dans l'animation en cours : le score change à ce moment-là
    const [scored, setScored] = useState(false);
    const [toast, setToast] = useState<{ key: string; text: string; tone: string } | null>(null);
    const [pass, setPass] = useState<{ key: number; at: Point } | null>(null);
    const [aim, setAim] = useState<Aim | null>(null);
    const drag = useRef<{ piece: number; start: Point } | null>(null);
    const latest = useRef(state);
    const refused = useRef(-1);
    const spin = useRef<Orientation>(IDENTITY);
    const lastScene = useRef<Scene | null>(null);
    const flip = you === 1;

    useEffect(() => {
        latest.current = state;
    }, [state]);

    // La partie affichée suit celle du serveur : un nouveau tir est d'abord animé ; un tir que j'ai déjà joué attend la
    // réponse du serveur ; une nouvelle partie remplace tout
    if (!anim && state !== display) {
        if (state.shots > display.shots && state.last && !small) {
            setScored(false);
            setAnim({shots: state.shots, last: state.last, next: state, local: false});
        } else if (state.shots >= display.shots || state.phase === "formation" || display.winner !== null) {
            if (state.shots === display.shots && state.idle > display.idle) {
                setToast({key: `idle-${state.shots}-${state.idle}`, tone: "foul", text: state.turn === you ? "Temps écoulé : à toi !" : `Temps écoulé : au tour de ${players[state.turn] ?? "?"}`});
            }
            setDisplay(state);
        }
    }

    const playing = display.phase === "play" && display.winner === null;
    const interactive = !!onPlay && !small && !anim && playing && you === display.turn && display.shots === state.shots;
    const aimKey = `${display.shots}-${display.idle}`;
    const current = interactive && aim?.key === aimKey ? aim : null;

    const paint = useCallback((scene: Scene) => {
        lastScene.current = scene;
        const el = canvas.current;
        const ctx = el?.getContext("2d");
        if (!el || !ctx || el.width === 0) return;
        const view: FootView = {vertical, flip};
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, el.width, el.height);
        ctx.drawImage(pitchImage(el.width, el.height, view), 0, 0);
        footTransform(ctx, el.width / (vertical ? VIEW_SHORT : VIEW_LONG), view);
        const {aim: shown} = scene;
        if (shown) drawAim(ctx, shown.from, shown.dir, shown.power, shown.alpha, shown.thumb);
        const mine = scene.playable < 0 ? [] : discsOf(scene.playable);
        scene.pieces.forEach((p, i) => i > 0 && drawDisc(ctx, i, p, view, mine.includes(i), i === scene.chosen));
        drawBall(ctx, scene.pieces[0]!, spin.current, view);
    }, [vertical, flip]);

    // Terrain au repos, et ma visée
    useEffect(() => {
        if (anim) return;
        const power = current ? aimOf(current.pull) : null;
        paint({
            pieces: display.pieces, playable: interactive ? you : -1, chosen: current?.piece ?? null,
            aim: current && power && power.power > 0 ? {from: display.pieces[current.piece]!, ...power, alpha: power.power < CANCEL_POWER ? 0.45 : 1, thumb: true} : null,
        });
    }, [anim, current, display, interactive, paint, you]);

    // Taille du canvas : la taille affichée, à la résolution de l'écran
    useEffect(() => {
        const el = canvas.current;
        if (!el) return;
        const resize = () => {
            const ratio = window.devicePixelRatio || 1;
            const rect = el.getBoundingClientRect();
            const width = Math.round(rect.width * ratio), height = Math.round(rect.height * ratio);
            if (el.width !== width || el.height !== height) {
                el.width = width;
                el.height = height;
            }
            if (lastScene.current) paint(lastScene.current);
        };
        const observer = new ResizeObserver(resize);
        observer.observe(el);
        resize();
        return () => observer.disconnect();
    }, [paint]);

    // Animation d'un tir : la flèche de l'adversaire, les palets qui glissent, puis la fête si c'est un but
    useEffect(() => {
        if (!anim) return;
        const {last, next} = anim;
        const {frames, noises, goalStep} = simulateFoot(last.from, last.piece, last.dir, last.speed, FRAME_EVERY);
        const intro = anim.local ? 0 : FOOT_INTRO_MS;
        const rollMs = (frames.length - 1) * FRAME_MS;
        const end = intro + rollMs + (last.goal !== null ? FOOT_GOAL_MS : FOOT_OUTRO_MS);
        const power = last.speed / FOOT_MAX_SPEED;
        let heard = 0, cheered = false;
        let shown = last.from[0]!;
        let t0 = -1, raf = 0;

        const tick = (now: number) => {
            if (t0 < 0) t0 = now;
            const t = now - t0;
            let pieces = last.from;
            if (t >= intro) {
                const f = Math.min(frames.length - 1, (t - intro) / FRAME_MS);
                while (heard < noises.length && noises[heard]!.step <= f * FRAME_EVERY) {
                    const noise = noises[heard++]!;
                    if ((f - noise.step / FRAME_EVERY) * FRAME_MS < LATE_MS) playNoise(noise);
                }
                const i = Math.min(frames.length - 1, Math.floor(f)), a = f - i;
                const from = frames[i]!, to = frames[i + 1] ?? from;
                pieces = from.map((p, n) => ({x: lerp(p.x, to[n]!.x, a), y: lerp(p.y, to[n]!.y, a)}));
                if (last.goal !== null && !cheered && f * FRAME_EVERY >= goalStep) {
                    cheered = true;
                    setScored(true);
                }
            }
            spin.current = roll(spin.current, pieces[0]!.x - shown.x, pieces[0]!.y - shown.y);
            shown = pieces[0]!;
            const grow = clamp01(t / (intro * 0.7));
            paint({
                pieces, playable: -1, chosen: null,
                aim: t < intro ? {from: last.from[last.piece]!, dir: last.dir, power: power * grow, alpha: 1, thumb: false} : null,
            });
            if (t < end) {
                raf = requestAnimationFrame(tick);
                return;
            }
            // fin : la partie affichée rattrape le serveur
            const fresh = latest.current.shots === anim.shots || refused.current === anim.shots ? latest.current : next;
            if (last.pass !== null && fresh.shots === anim.shots && fresh.turn === last.seat) setPass({key: anim.shots, at: fresh.pieces[last.pass]!});
            setDisplay(fresh);
            setScored(false);
            setAnim(null);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [anim, paint]);

    // coup de sifflet au coup d'envoi
    const started = display.phase === "play" && display.shots === 0 && !small;
    useEffect(() => {
        if (started) sound.game("footWhistle");
    }, [started]);

    // Partie finie et palets posés : on laisse voir le terrain un instant
    const finished = !anim && display.winner !== null && display.shots === state.shots;
    const settled = useRef(onSettled);
    useEffect(() => {
        settled.current = onSettled;
    }, [onSettled]);
    useEffect(() => {
        if (!finished) return;
        const timer = setTimeout(() => settled.current?.(), 1800);
        return () => clearTimeout(timer);
    }, [finished]);

    const pointAt = (e: ReactPointerEvent<HTMLCanvasElement>): Point => {
        const rect = e.currentTarget.getBoundingClientRect();
        const unit = (vertical ? VIEW_SHORT : VIEW_LONG) / rect.width;
        return toPitch({x: (e.clientX - rect.left) * unit, y: (e.clientY - rect.top) * unit}, {vertical, flip});
    };

    const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (!interactive) return;
        const start = pointAt(e);
        // sur un de mes palets : c'est lui ; ailleurs : celui déjà choisi
        const piece = discAt(display.pieces, you, start, e.pointerType === "mouse" ? DISC_SLACK.mouse : DISC_SLACK.touch) ?? current?.piece;
        if (piece === undefined) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {piece, start};
        setAim({key: aimKey, piece, pull: {x: 0, y: 0}});
    };
    const pullAt = (e: ReactPointerEvent<HTMLCanvasElement>, start: Point): Point => {
        const p = pointAt(e), pull = {x: p.x - start.x, y: p.y - start.y}, l = Math.hypot(pull.x, pull.y);
        return l > PULL_MAX ? {x: pull.x / l * PULL_MAX, y: pull.y / l * PULL_MAX} : pull;
    };
    const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
        const d = drag.current;
        if (d && interactive) setAim({key: aimKey, piece: d.piece, pull: pullAt(e, d.start)});
    };
    const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
        const d = drag.current;
        drag.current = null;
        if (!d || !interactive) return;
        const pull = pullAt(e, d.start);
        if (aimOf(pull).power < CANCEL_POWER) setAim({key: aimKey, piece: d.piece, pull: {x: 0, y: 0}});
        else shoot(d.piece, pull);
    };
    const onPointerCancel = () => {
        const d = drag.current;
        drag.current = null;
        if (d) setAim({key: aimKey, piece: d.piece, pull: {x: 0, y: 0}});
    };

    const shoot = (piece: number, pull: Point) => {
        const {dir, power} = aimOf(pull);
        if (!interactive || power < FOOT_MIN_POWER) return;
        const move = {piece, dir, power};
        // même calcul que le serveur : le tir part tout de suite
        const next = footPlay(display, you, move);
        if (!next?.last) return;
        setAim(null);
        setPass(null);
        setScored(false);
        refused.current = -1;
        setAnim({shots: next.shots, last: next.last, next, local: true});
        void Promise.resolve(onPlay!(move)).then(ok => {
            if (ok !== false) return;
            // refusé : on revient à la partie du serveur, tout de suite ou à la fin de l'animation
            refused.current = next.shots;
            setDisplay(latest.current);
        });
    };

    const onKeyDown = (e: ReactKeyboardEvent) => {
        if (!interactive) return;
        const digit = Number(e.key);
        const piece = current?.piece ?? discsOf(you)[5]!;
        // sans visée : droit vers le ballon, à mi-force
        const ball = display.pieces[0]!, at = display.pieces[piece]!;
        const toBall = Math.hypot(ball.x - at.x, ball.y - at.y) || 1;
        const pull = current && aimOf(current.pull).power > 0 ? current.pull
            : {x: (at.x - ball.x) / toBall * PULL_MAX / 2, y: (at.y - ball.y) / toBall * PULL_MAX / 2};
        const turn = (degrees: number) => {
            const a = degrees * Math.PI / 180;
            return {x: pull.x * Math.cos(a) - pull.y * Math.sin(a), y: pull.x * Math.sin(a) + pull.y * Math.cos(a)};
        };
        const scale = (step: number) => {
            const l = Math.hypot(pull.x, pull.y), to = Math.min(PULL_MAX, Math.max(PULL_MAX * CANCEL_POWER, l + step));
            return {x: pull.x / l * to, y: pull.y / l * to};
        };
        const angle = e.shiftKey ? 0.5 : 3;
        if (digit >= 1 && digit <= 6) setAim({key: aimKey, piece: discsOf(you)[digit - 1]!, pull: {x: 0, y: 0}});
        else if (e.key === "ArrowLeft") setAim({key: aimKey, piece, pull: turn(-angle)});
        else if (e.key === "ArrowRight") setAim({key: aimKey, piece, pull: turn(angle)});
        else if (e.key === "ArrowUp") setAim({key: aimKey, piece, pull: scale(1.5)});
        else if (e.key === "ArrowDown") setAim({key: aimKey, piece, pull: scale(-1.5)});
        else if ((e.key === "Enter" || e.key === " ") && current) shoot(piece, pull);
        else return;
        e.preventDefault();
    };

    const pitch = (
        <canvas ref={canvas} className={`foot-pitch ${interactive ? "interactive" : ""} ${vertical ? "vertical" : ""}`} role={small ? "img" : "application"}
                tabIndex={interactive ? 0 : -1}
                aria-label={small ? "Terrain de foot de palets" : "Terrain : tire un de tes palets en arrière puis lâche. Au clavier : 1 à 6 pour choisir, flèches pour viser, Entrée pour tirer"}
                onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onKeyDown={onKeyDown}/>
    );
    if (small) return <div className="foot small">{pitch}</div>;

    const member = (seat: number) => room?.members.find(m => m.id === room.seats[seat]);
    const name = (seat: number) => member(seat)?.name ?? players[seat] ?? "?";
    // une victoire ne s'affiche qu'une fois le but vu
    const wins = (seat: number) => (room?.scores[member(seat)?.id ?? ""] ?? 0) - (state.winner === seat && display.winner === null ? 1 : 0);
    const score = scored && anim ? anim.next.score : display.score;
    const active = display.winner !== null || display.phase === "formation" ? null : anim ? anim.last.seat : display.turn;
    const goal = scored && anim ? anim.last : null;
    const status = display.winner !== null ? (display.winner === you ? "Tu as gagné !" : `${name(display.winner)} a gagné`)
        : display.phase === "formation" ? "Choix des formations"
            : active === you ? (anim ? "Ton tir…" : "À toi de jouer") : anim ? `${name(active!)} tire…` : `Au tour de ${name(active!)}`;
    const watchers = room?.members.filter(m => m.seat === null).length ?? 0;
    const maxPasses = Number(display.rules.passes);
    const hint = interactive ? (current ? "Tire en arrière, puis lâche" : display.passes === 0 ? "Tire un de tes palets en arrière"
        : display.passes === maxPasses ? "Dernier tir : plus de passe" : maxPasses ? `Passe ${display.passes} sur ${maxPasses} : rejoue` : "Belle passe : rejoue")
        : you < 0 ? "Tu regardes la partie" : watchers > 0 ? `${watchers} spectateur${watchers > 1 ? "s" : ""}`
            : `Premier à ${display.rules.goals} but${display.rules.goals === "1" ? "" : "s"}`;
    const bubble = pass && !anim && pass.key === display.shots ? toView(pass.at, {vertical, flip}) : null;
    const percent = (v: number, along: boolean) => `${v / (along === vertical ? VIEW_SHORT : VIEW_LONG) * 100}%`;
    const turnMs = footTurnMs(display.rules);

    const card = (seat: 0 | 1) => {
        const m = member(seat);
        return (
            <div key={seat} className={`billard-card foot-card seat-${seat === (flip ? 1 : 0) ? 0 : 1} ${active === seat ? "active" : ""}`}
                 style={{"--team": TEAM_COLORS[seat].main} as CSSProperties}>
                <Avatar seed={m?.avatar ?? null} fallback={name(seat)} size={2.6}/>
                <div className="billard-card-main">
                    <div className="billard-card-name">
                        <i className="foot-team" aria-label={seat === 0 ? "Palets rouges" : "Palets bleus"}/>
                        <strong>{name(seat)}</strong>
                        {seat === you && <small>toi</small>}
                        {m?.bot != null && <small>robot</small>}
                        {m && !m.online && <small className="away">{m.replaced ? "un robot joue" : "hors ligne"}</small>}
                        {m && room && <span className="billard-card-score" title="Manches gagnées">{wins(seat)}</span>}
                    </div>
                    <div className="foot-clock" aria-hidden>
                        {turnMs !== null && room?.clock && !anim && playing && active === seat && (
                            <i key={`${aimKey}-${room.version}`} style={{animationDuration: `${turnMs}ms`, animationDelay: `${Math.min(0, room.clock.left - turnMs)}ms`}}/>
                        )}
                    </div>
                </div>
            </div>
        );
    };
    const seats: [0 | 1, 0 | 1] = flip ? [1, 0] : [0, 1];

    return (
        <div className="foot">
            <div className="billard-hud foot-hud">
                {card(seats[0])}
                <div className="billard-status">
                    <p className="foot-score" aria-label={`Score : ${name(seats[0])} ${score[seats[0]]}, ${name(seats[1])} ${score[seats[1]]}`}>
                        <b key={`a${score[seats[0]]}`}>{score[seats[0]]}</b><span>–</span><b key={`b${score[seats[1]]}`}>{score[seats[1]]}</b>
                    </p>
                    <p className={`billard-turn ${interactive ? "mine" : ""}`} aria-live="polite">{status}</p>
                    <p className="billard-hint">{hint}</p>
                </div>
                {card(seats[1])}
            </div>
            <div className="foot-stage">
                {pitch}
                {bubble && <span key={pass!.key} className="foot-pass" style={{left: percent(bubble.x, true), top: percent(bubble.y, false)}}>Belle passe !</span>}
                {goal && (
                    <div className="foot-goal" role="status" style={{"--team": TEAM_COLORS[goal.goal!].main} as CSSProperties}>
                        <strong>BUT !</strong>
                        <span>{goal.goal !== goal.seat ? `${name(goal.seat)} marque contre son camp` : goal.goal === you ? "Tu marques !" : `${name(goal.goal!)} marque`}</span>
                    </div>
                )}
                {toast && <p key={toast.key} className={`billard-toast ${toast.tone}`} role="status">{toast.text}</p>}
                {display.phase === "formation" && (
                    you >= 0 && !display.ready[you as 0 | 1] && onPlay
                        ? <FormationPicker seat={you as 0 | 1} clock={room?.clock ?? null} first={display.kickoff === you} other={name(1 - you)}
                                           onPick={choice => void onPlay(choice)}/>
                        : <p className="foot-waiting" role="status">{you < 0 ? "Les joueurs choisissent leurs formations…" : `${name(1 - you)} choisit ses formations…`}</p>
                )}
            </div>
        </div>
    );
}

// Petit terrain d'une formation : mon camp, mon but en bas
function FormationMap({formation, side, color}: { formation: Formation; side: keyof FormationChoice; color: string }) {
    return (
        <svg viewBox={`-3 -3 ${PITCH_W + 6} ${PITCH_L / 2 + 13}`} aria-hidden>
            <rect width={PITCH_W} height={PITCH_L / 2 + 6} rx="4" fill="#279150"/>
            <path d={`M31 0A19 19 0 0 0 69 0M21 ${PITCH_L / 2}V${PITCH_L / 2 - 20}H79V${PITCH_L / 2}`} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2"/>
            {formationSpots(formation, side).map((p, i) => (
                <circle key={i} cx={p.y} cy={PITCH_L / 2 - p.x} r={i === 0 ? 7 : 6} fill={color} stroke="#fff" strokeWidth={i === 0 ? 2.4 : 1.4}/>
            ))}
        </svg>
    );
}

// Choix des deux formations ; juste avant la fin du temps, le choix en cours part tout seul
function FormationPicker({seat, clock, first, other, onPick}: {
    seat: 0 | 1; clock: RoomView["clock"]; first: boolean; other: string; onPick: (choice: FormationChoice) => void;
}) {
    const [choice, setChoice] = useState(savedFormations);
    const pick = useRef(() => onPick(choice));
    useEffect(() => {
        pick.current = () => onPick(choice);
    }, [choice, onPick]);
    const left = clock?.left ?? null;
    useEffect(() => {
        if (left === null) return;
        const timer = setTimeout(() => pick.current(), Math.max(0, left - 2000));
        return () => clearTimeout(timer);
    }, [left]);

    const validate = () => {
        try {
            localStorage.setItem(FORMATION_KEY, JSON.stringify(choice));
        } catch {
            // navigation privée : le choix vaut pour cette partie
        }
        onPick(choice);
    };

    return (
        <div className="foot-formations">
            <h2>Choisis tes formations</h2>
            <p>{first ? "C'est toi qui engages" : `${other} engage`}</p>
            {([["attack", "Quand tu engages"], ["defence", "Quand l'autre engage"]] as const).map(([side, label]) => (
                <div key={side} role="radiogroup" aria-label={label}>
                    <h3>{label}</h3>
                    <div className="foot-formation-list">
                        {FORMATIONS.map(f => (
                            <button key={f} type="button" role="radio" aria-checked={choice[side] === f} className={choice[side] === f ? "on" : ""}
                                    onClick={() => setChoice(c => ({...c, [side]: f}))}>
                                <FormationMap formation={f} side={side} color={TEAM_COLORS[seat].main}/>
                                <span>{f}</span>
                            </button>
                        ))}
                    </div>
                </div>
            ))}
            <button type="button" className="multi-btn primary" onClick={validate}>C'est bon</button>
            {clock && <div className="foot-clock" aria-hidden><i style={{animationDuration: `${clock.ms}ms`, animationDelay: `${clock.left - clock.ms}ms`}}/></div>}
        </div>
    );
}

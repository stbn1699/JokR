import {defaultSettings, type SettingsOf} from "./gameSettings.js";
import {
    discsOf, FOOT_MAX_SPEED, footShotDuration, PITCH_L, PITCH_W, type Pieces, type Point, simulateFoot,
} from "./footPhysics.js";

/*
 * Foot de palets (onglet Multijoueur), deux joueurs, six palets chacun dont un gardien.
 * - Avant le match, chacun choisit deux formations sans voir celles de l'autre : une quand il engage (`attack`), une
 *   quand l'adversaire engage (`defence`).
 * - À son tour, on lance un de ses palets. Un seul tir, sauf si on réussit une passe : le ballon touche deux palets
 *   différents de son équipe pendant le tir (ce que touchent les adversaires ne compte pas). Il se colle au deuxième, qui
 *   se replace derrière lui (voir footPhysics.ts), et on rejoue. Au plus `passes` passes d'affilée (réglage) : la suivante
 *   ne fait plus rejouer.
 * - But : tout le monde se replace, et celui qui a encaissé engage. Contre son camp, le but est pour l'adversaire.
 *   Le premier au nombre de buts choisi gagne : il n'y a pas de match nul.
 * - Temps par tir (réglage `time`, en secondes) : écoulé, le tour passe à l'adversaire (`footTick`, appelé par la
 *   minuterie du salon). Après IDLE_MAX tours passés de suite, plus personne ne joue : la minuterie s'arrête.
 * Un coup : { attack, defence } (formations), puis { piece, dir: {x, y}, power (0 à 1) }.
 * Fonctions pures, sans hasard. Terrain et pièces : voir footPhysics.ts.
 */

export const FORMATIONS = ["1-4-1", "1-3-2", "1-2-3", "1-2-1-2"] as const;
export type Formation = (typeof FORMATIONS)[number];
export type FormationChoice = { attack: Formation; defence: Formation };
export const DEFAULT_FORMATIONS: FormationChoice = {attack: "1-4-1", defence: "1-4-1"};

export const FOOT_MIN_POWER = 0.08;
// temps pour choisir ses formations
const FORMATION_MS = 30_000;
// marge pour un tir envoyé à la dernière seconde
const LATE_MS = 1_200;
const IDLE_MAX = 6;

// Places des cinq joueurs de champ, du point de vue de leur équipe : distance à sa ligne de but, écart au milieu.
// Engager met l'équipe plus haut sur le terrain que défendre.
const pair = (d: number, side: number): [number, number][] => [[d, -side], [d, side]];
const SPOTS: Record<Formation, Record<keyof FormationChoice, [number, number][]>> = {
    "1-4-1": {attack: [...pair(37, 33), ...pair(30, 11), [55, 0]], defence: [...pair(18, 26), ...pair(14, 9), [55, 0]]},
    "1-3-2": {attack: [...pair(33, 28), [28, 0], ...pair(60, 10)], defence: [...pair(14, 25), [24, 0], ...pair(38, 14)]},
    "1-2-3": {attack: [...pair(29, 10), ...pair(52, 28), [56, 0]], defence: [...pair(13, 10.5), ...pair(38, 28), [39, 0]]},
    "1-2-1-2": {attack: [...pair(25, 15.5), [46, 0], ...pair(60, 15)], defence: [...pair(14, 15.5), [30, 0], ...pair(46, 15)]},
};

// Places d'une équipe, gardien en premier, du point de vue de la place 0 (but à gauche)
export const formationSpots = (formation: Formation, side: keyof FormationChoice): Point[] =>
    [[0, 0] as [number, number], ...SPOTS[formation][side]].map(([d, off]) => ({x: d, y: PITCH_W / 2 + off}));

// Dernier tir joué (rejoué en animation par le navigateur)
export type FootShot = {
    seat: 0 | 1;
    piece: number;
    from: Pieces;
    dir: Point;
    speed: number;
    steps: number;
    goal: 0 | 1 | null;
    // palet qui a reçu la passe (null : pas de passe)
    pass: number | null;
};

export type FootRules = Pick<SettingsOf<"foot">, "goals" | "time" | "passes">;

export type FootState = {
    rules: FootRules;
    phase: "formation" | "play";
    // formations choisies ; pendant le choix, celles de l'adversaire sont cachées (`ready` dit s'il a choisi)
    formations: [FormationChoice | null, FormationChoice | null];
    ready: [boolean, boolean];
    // qui engage (au début, puis celui qui a encaissé)
    kickoff: 0 | 1;
    pieces: Pieces;
    // pendant le choix des formations : la première place qui n'a pas choisi
    turn: 0 | 1;
    score: [number, number];
    winner: 0 | 1 | null;
    // nombre de tirs joués (le navigateur anime chaque nouveau tir), et tours passés de suite, temps écoulé
    shots: number;
    // passes qui ont fait rejouer le joueur dont c'est le tour
    passes: number;
    idle: number;
    last: FootShot | null;
};

export type FootShotMove = { piece: number; dir: Point; power: number };
export type FootMove = FormationChoice | FootShotMove;

// Toutes les pièces à leur place pour l'engagement de `kickoff`
export function kickoffPieces(formations: FootState["formations"], kickoff: 0 | 1): Pieces {
    const team = (seat: 0 | 1) => {
        const side = seat === kickoff ? "attack" : "defence";
        const spots = formationSpots((formations[seat] ?? DEFAULT_FORMATIONS)[side], side);
        return seat === 0 ? spots : spots.map(p => ({x: PITCH_L - p.x, y: PITCH_W - p.y}));
    };
    return [{x: PITCH_L / 2, y: PITCH_W / 2}, ...team(0), ...team(1)];
}

export function footStart(round: number, settings: FootRules = defaultSettings("foot")): FootState {
    const kickoff = round % 2 === 0 ? 0 : 1;
    return {
        rules: {goals: settings.goals, time: settings.time, passes: settings.passes}, phase: "formation", formations: [null, null], ready: [false, false], kickoff,
        pieces: kickoffPieces([null, null], kickoff), turn: 0, score: [0, 0], winner: null, shots: 0, passes: 0, idle: 0, last: null,
    };
}

export const footOver = (s: FootState) => s.winner !== null;

// Formations choisies : le match commence quand les deux y sont
function withFormations(s: FootState, formations: FootState["formations"]): FootState {
    const ready: [boolean, boolean] = [formations[0] !== null, formations[1] !== null];
    if (!ready[0] || !ready[1]) return {...s, formations, ready, turn: ready[0] ? 1 : 0};
    return {...s, phase: "play", formations, ready, turn: s.kickoff, pieces: kickoffPieces(formations, s.kickoff)};
}

const isFormation = (v: unknown): v is Formation => FORMATIONS.includes(v as Formation);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function footPlay(s: FootState, seat: number, move: unknown): FootState | null {
    if (footOver(s) || (seat !== 0 && seat !== 1) || typeof move !== "object" || move === null) return null;
    const m = move as Record<string, unknown>;
    if (s.phase === "formation") {
        if (s.ready[seat] || !isFormation(m.attack) || !isFormation(m.defence)) return null;
        const choice: FormationChoice = {attack: m.attack, defence: m.defence};
        return withFormations(s, seat === 0 ? [choice, s.formations[1]] : [s.formations[0], choice]);
    }

    if (seat !== s.turn) return null;
    const {piece, power} = m;
    const raw = m.dir as Record<string, unknown> | null | undefined;
    if (!finite(piece) || !discsOf(seat).includes(piece) || !finite(power) || power < FOOT_MIN_POWER || power > 1) return null;
    if (typeof raw !== "object" || raw === null || !finite(raw.x) || !finite(raw.y)) return null;
    const length = Math.sqrt(raw.x * raw.x + raw.y * raw.y);
    if (!(length > 1e-9) || !Number.isFinite(length)) return null;
    const dir = {x: raw.x / length, y: raw.y / length};

    const speed = power * FOOT_MAX_SPEED;
    const shot = simulateFoot(s.pieces, piece, dir, speed);
    const other = (1 - seat) as 0 | 1;
    const {pass} = shot;
    const last: FootShot = {seat, piece, from: s.pieces, dir, speed, steps: shot.steps, goal: shot.goal, pass};
    const again = pass !== null && (s.rules.passes === "0" || s.passes < Number(s.rules.passes));
    const next: FootState = {...s, pieces: shot.pieces, turn: again ? seat : other, passes: again ? s.passes + 1 : 0, shots: s.shots + 1, idle: 0, last};
    if (shot.goal === null) return next;

    const score: [number, number] = [...s.score];
    score[shot.goal]++;
    // dernier but : les pièces restent où elles sont, le ballon au fond du filet
    if (score[shot.goal] >= Number(s.rules.goals)) return {...next, score, winner: shot.goal};
    const kickoff = (1 - shot.goal) as 0 | 1;
    return {...next, score, kickoff, turn: kickoff, pieces: kickoffPieces(s.formations, kickoff)};
}

// Ce que voit la place `seat` : pendant le choix, pas les formations de l'autre
export function footView(s: FootState, seat: number): FootState {
    if (s.phase !== "formation") return s;
    return {...s, formations: [seat === 0 ? s.formations[0] : null, seat === 1 ? s.formations[1] : null]};
}

export const footPause = (s: FootState) => s.last ? footShotDuration(s.last.steps, s.last.goal !== null) : 0;

// Temps laissé au joueur pour son tir, sans l'animation du précédent (null : sans limite)
export const footTurnMs = (rules: FootRules): number | null => Number(rules.time) * 1000 || null;

// Minuterie du salon : ce qu'on attend, et le temps qu'il reste (null : pas de limite)
export function footClock(s: FootState): { key: string; ms: number } | null {
    const turn = footTurnMs(s.rules);
    if (footOver(s) || turn === null || s.idle >= IDLE_MAX) return null;
    if (s.phase === "formation") return {key: "formation", ms: FORMATION_MS};
    // un tour passé n'a pas d'animation à attendre
    return {key: `${s.shots}-${s.idle}`, ms: turn + LATE_MS + (s.idle === 0 ? footPause(s) : 0)};
}

// Temps écoulé : formations par défaut pour qui n'a pas choisi, sinon le tour passe
export function footTick(s: FootState): FootState {
    if (footOver(s)) return s;
    if (s.phase === "formation") return withFormations(s, [s.formations[0] ?? DEFAULT_FORMATIONS, s.formations[1] ?? DEFAULT_FORMATIONS]);
    return {...s, turn: (1 - s.turn) as 0 | 1, passes: 0, idle: s.idle + 1};
}

export const isShot = (move: FootMove): move is FootShotMove => "piece" in move;

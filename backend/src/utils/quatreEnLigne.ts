import {alignedRun, windowsOf} from "./alignment.js";
import {defaultSettings, type SettingsOf} from "./gameSettings.js";

/*
 * Quatre en ligne (onglet Multijoueur) : grille verticale (7 colonnes sur 6 rangées, 8 × 7 ou 9 × 7), deux joueurs.
 * - La place 0 joue les jetons jaunes, la place 1 les rouges ; qui commence change à chaque partie.
 * - On choisit une colonne, le jeton tombe tout en bas ; aligner 4 jetons (ou 5, réglage) gagne.
 * - Grille pleine sans alignement : match nul.
 * Variantes (gameSettings.ts) :
 * - éjection : on peut aussi retirer un de ses jetons de la rangée du bas (coup `cols + colonne`), la colonne descend.
 *   Un retrait qui aligne les jetons des deux joueurs fait gagner celui qui l'a joué. Match nul après MAX_EJECTION coups ;
 * - à l'envers : celui qui aligne perd ;
 * - récolte : on remplit la grille ; chaque suite de 4 (ou 5) cases alignées vaut un point, le plus de points gagne.
 * Fonctions pures : le salon (services/rooms.ts) garde la partie et appelle `quatrePlay`.
 */

export type QuatreState = {
    // cases rangée par rangée, du haut (rangée 0) vers le bas : rangée r, colonne c → r * cols + c
    cells: (0 | 1 | null)[];
    turn: 0 | 1;
    winner: 0 | 1 | null;
    // cases de l'alignement gagnant (récolte : null, voir `harvest`)
    line: number[] | null;
    draw: boolean;
    // case du dernier jeton posé (null après un retrait)
    last: number | null;
    cols: number;
    rows: number;
    align: number;
    variant: SettingsOf<"quatre">["variant"];
    // récolte : points de chaque place et cases qui en ont rapporté
    points: [number, number];
    harvest: number[];
    moves: number;
};

export const MAX_EJECTION = 150;

export function quatreStart(round: number, settings: Pick<SettingsOf<"quatre">, "variant" | "grid" | "align"> = defaultSettings("quatre")): QuatreState {
    const [cols, rows] = settings.grid.split("x").map(Number) as [number, number];
    return {
        cells: Array(cols * rows).fill(null), turn: round % 2 === 0 ? 0 : 1, winner: null, line: null, draw: false, last: null,
        cols, rows, align: Number(settings.align), variant: settings.variant, points: [0, 0], harvest: [], moves: 0,
    };
}

export const quatreOver = (s: QuatreState) => s.winner !== null || s.draw;

// Éjection : la place `seat` peut retirer son jeton du bas de la colonne `col`
export const quatreCanEject = (s: QuatreState, seat: number, col: number) =>
    s.variant === "ejection" && !quatreOver(s) && s.cells[(s.rows - 1) * s.cols + col] === seat;

// Coups permis de la place dont c'est le tour
export function quatreMoves(s: QuatreState): number[] {
    if (quatreOver(s)) return [];
    const cols = Array.from({length: s.cols}, (_, c) => c);
    return [...cols.filter(c => s.cells[c] === null), ...cols.filter(c => quatreCanEject(s, s.turn, c)).map(c => s.cols + c)];
}

// Coup de la place `seat` : jeton dans la colonne `move`, ou retrait (`cols + colonne`) ; null si le coup est refusé
export function quatrePlay(s: QuatreState, seat: number, move: unknown): QuatreState | null {
    if (quatreOver(s) || seat !== s.turn) return null;
    if (typeof move !== "number" || !quatreMoves(s).includes(move)) return null;
    const {cols, rows, align} = s;
    const me = s.turn, other = me === 0 ? 1 : 0;
    const cells = [...s.cells];
    const next: QuatreState = {...s, cells, turn: other, moves: s.moves + 1, last: null};

    if (move >= cols) {
        const col = move - cols;
        for (let r = rows - 1; r > 0; r--) cells[r * cols + col] = cells[(r - 1) * cols + col]!;
        cells[col] = null;
        // la colonne entière a bougé : des alignements ont pu se former pour les deux
        const runs = Array.from({length: rows}, (_, r) => alignedRun(cells, cols, rows, r * cols + col, align)).filter(l => l !== null);
        const run = runs.find(l => cells[l[0]!] === me) ?? runs[0];
        if (run) return {...next, line: run, winner: cells[run[0]!] as 0 | 1};
    } else {
        let row = rows - 1;
        while (cells[row * cols + move] !== null) row--;
        const cell = row * cols + move;
        cells[cell] = me;
        next.last = cell;
        if (s.variant === "recolte") {
            const scored = windowsOf(cols, rows, align).filter(w => w.includes(cell) && w.every(i => cells[i] === me));
            next.points = [...s.points];
            next.points[me] += scored.length;
            if (scored.length) next.harvest = [...new Set([...s.harvest, ...scored.flat()])];
            if (cells.every(c => c !== null)) {
                const [a, b] = next.points;
                next.winner = a === b ? null : a > b ? 0 : 1;
                next.draw = a === b;
            }
            return next;
        }
        const line = alignedRun(cells, cols, rows, cell, align);
        if (line) return {...next, line, winner: s.variant === "envers" ? other : me};
    }
    // plus aucun coup possible (ou partie qui tourne en rond) : match nul
    next.draw = quatreMoves(next).length === 0 || (s.variant === "ejection" && next.moves >= MAX_EJECTION);
    return next;
}

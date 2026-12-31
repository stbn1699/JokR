import type {Request, Response} from "express";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {PuzzleStore, type PuzzleOptions} from "../services/PuzzleStore.js";
import {BineroService} from "../services/Binero.service.js";
import {GalaxiesService} from "../services/Galaxies.service.js";
import {QueensService} from "../services/Queens.service.js";
import {RikudoService} from "../services/Rikudo.service.js";
import {ShikakuService} from "../services/Shikaku.service.js";
import {SudokuService} from "../services/Sudoku.service.js";
import {TectonicService} from "../services/Tectonic.service.js";
import {TraceService} from "../services/Trace.service.js";
import {createBineroController} from "./Binero.controller.js";
import {createGalaxiesController} from "./Galaxies.controller.js";
import {createQueensController} from "./Queens.controller.js";
import {createRikudoController} from "./Rikudo.controller.js";
import {createShikakuController} from "./Shikaku.controller.js";
import {createSudokuController} from "./Sudoku.controller.js";
import {createTectonicController} from "./Tectonic.controller.js";
import {createTraceController} from "./Trace.controller.js";

/*
 * Fin de partie des 8 premiers puzzles : ce que le joueur reçoit et ce qui est enregistré, dans chaque cas
 * (invité, partie libre, défi du jour, niveau, niveau de saison). La solution est toujours acceptée : ce sont les
 * gains qui sont vérifiés ici, pas les règles des jeux.
 */
const {tracker, seasonComplete} = vi.hoisted(() => ({
    tracker: {started: vi.fn(), failed: vi.fn(), finished: vi.fn()},
    seasonComplete: vi.fn(),
}));
vi.mock("../services/tracker.js", () => ({tracker}));
vi.mock("../db/pool.js", () => ({pool: {}}));
vi.mock("../repository/SeasonLevels.repository.js", () => ({
    SeasonLevelsRepository: class {
        complete = seasonComplete;
    },
}));

const PLAYED_MS = 42_000;
const BASE_XP = 50;

const progression = {recordWin: vi.fn()};
const games = {getBaseXp: vi.fn()};
const daily = {recordResult: vi.fn()};
const levels = {complete: vi.fn()};

type Validate = (req: Request, res: Response, next: (err?: unknown) => void) => void;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- chaque contrôleur a son service et sa grille
type Create = (...args: any[]) => { validate: unknown };
type Case = {
    code: string; create: Create; service: { validate: unknown }; puzzle: unknown; clues: number; answer: string;
    // attendu en partie libre
    win: { xp: number; credits: number; gridSize: number; emptyCells: number };
};

const accept = <S extends { validate: unknown }>(service: S): S => Object.assign(service, {validate: () => true, respectsClues: () => true});
const square = (n: number) => Array.from({length: n}, () => Array<number>(n).fill(0));

const CASES: Case[] = [
    {code: "SUDOKU", create: createSudokuController, service: accept(new SudokuService()), puzzle: square(9), clues: 30, answer: "grid", win: {xp: 94, credits: 9, gridSize: 9, emptyCells: 51}},
    {code: "BINERO", create: createBineroController, service: accept(new BineroService()), puzzle: square(10), clues: 45, answer: "grid", win: {xp: 88, credits: 9, gridSize: 10, emptyCells: 55}},
    {code: "RIKUDO", create: createRikudoController, service: accept(new RikudoService()), puzzle: {cells: Array(60).fill(0)}, clues: 22, answer: "values", win: {xp: 45, credits: 6, gridSize: 60, emptyCells: 38}},
    {code: "TECTONIC", create: createTectonicController, service: accept(new TectonicService()), puzzle: {width: 7, height: 7}, clues: 14, answer: "values", win: {xp: 75, credits: 9, gridSize: 7, emptyCells: 35}},
    {code: "GALAXIES", create: createGalaxiesController, service: accept(new GalaxiesService()), puzzle: {width: 9, height: 9}, clues: 3, answer: "regions", win: {xp: 69, credits: 9, gridSize: 9, emptyCells: 3}},
    {code: "SHIKAKU", create: createShikakuController, service: accept(new ShikakuService()), puzzle: {width: 10, height: 10}, clues: 2, answer: "regions", win: {xp: 33, credits: 6, gridSize: 10, emptyCells: 2}},
    {code: "QUEENS", create: createQueensController, service: accept(new QueensService()), puzzle: {size: 9}, clues: 1, answer: "queens", win: {xp: 47, credits: 9, gridSize: 9, emptyCells: 1}},
    {code: "TRACE", create: createTraceController, service: accept(new TraceService()), puzzle: {size: 7}, clues: 2, answer: "path", win: {xp: 50, credits: 6, gridSize: 7, emptyCells: 2}},
];

// Joue une partie jusqu'à la validation et renvoie la réponse
async function finish(c: Case, userId: string | undefined, options: PuzzleOptions = {}) {
    const store = new PuzzleStore<unknown>();
    const gameId = store.create(c.puzzle, c.clues, options);
    vi.advanceTimersByTime(PLAYED_MS);
    const validate = c.create(c.service, store, progression, games, daily, levels).validate as Validate;
    const body = await new Promise<{ status: string; data: Record<string, unknown> }>((resolve, reject) => {
        const res = {locals: {userId}, status: () => res, json: resolve};
        validate({body: {gameId, [c.answer]: [1]}} as Request, res as unknown as Response, reject);
    });
    expect(store.get(gameId)).toBeUndefined();
    expect(store.getFinished(gameId)).toBeDefined();
    expect(tracker.finished).toHaveBeenCalledExactlyOnceWith(gameId, PLAYED_MS, userId);
    expect(body.status).toBe("ok");
    return body.data;
}

beforeEach(() => {
    vi.useFakeTimers({now: new Date("2026-12-27T12:00:00Z")});
    vi.clearAllMocks();
    games.getBaseXp.mockResolvedValue(BASE_XP);
    // ce que la progression renvoie peut différer de ce qui est demandé (bonus) : c'est sa réponse qui compte
    progression.recordWin.mockResolvedValue({personalBest: true, xp: 1234, credits: 56, streak: 7});
});
afterEach(() => vi.useRealTimers());

describe.each(CASES)("Fin de partie $code", c => {
    const saved = {gridSize: c.win.gridSize, emptyCells: c.win.emptyCells, durationMs: PLAYED_MS};
    const paid = {xp: 1234, credits: 56, durationMs: PLAYED_MS, personalBest: true, streak: 7};

    it("invité : le temps seulement, rien d'enregistré", async () => {
        expect(await finish(c, undefined)).toEqual({xp: undefined, durationMs: PLAYED_MS});
        expect(progression.recordWin).not.toHaveBeenCalled();
    });

    it("partie libre : XP et crédits", async () => {
        expect(await finish(c, "joueur")).toEqual({...paid, rewardMultiplier: 1, daily: undefined});
        expect(progression.recordWin).toHaveBeenCalledExactlyOnceWith("joueur", c.code, c.win.xp, saved, c.win.credits);
        expect(games.getBaseXp).toHaveBeenCalledWith(c.code);
        expect(daily.recordResult).not.toHaveBeenCalled();
    });

    it("défi du jour : gains doublés la première fois, rien ensuite", async () => {
        daily.recordResult.mockResolvedValueOnce({counted: true});
        expect(await finish(c, "joueur", {daily: "2026-12-27"})).toEqual({...paid, rewardMultiplier: 2, daily: {counted: true}});
        expect(daily.recordResult).toHaveBeenCalledExactlyOnceWith(c.code, "2026-12-27", "joueur", PLAYED_MS);
        expect(progression.recordWin).toHaveBeenCalledExactlyOnceWith("joueur", c.code, c.win.xp * 2, saved, c.win.credits * 2);

        vi.clearAllMocks();
        daily.recordResult.mockResolvedValueOnce({counted: false});
        expect(await finish(c, "joueur", {daily: "2026-12-27"})).toEqual({xp: undefined, durationMs: PLAYED_MS, daily: {counted: false}});
        expect(progression.recordWin).not.toHaveBeenCalled();
    });

    it("niveau : gains à la première réussite seulement", async () => {
        levels.complete.mockResolvedValueOnce({first: true});
        expect(await finish(c, "joueur", {level: 500})).toEqual({...paid, rewardMultiplier: 1, level: {level: 500, first: true, tutorialDone: false}});
        expect(levels.complete).toHaveBeenCalledExactlyOnceWith("joueur", c.code, 500, PLAYED_MS);
        expect(progression.recordWin).toHaveBeenCalledExactlyOnceWith("joueur", c.code, c.win.xp, saved, c.win.credits);

        vi.clearAllMocks();
        levels.complete.mockResolvedValueOnce({first: false});
        expect(await finish(c, "joueur", {level: 500})).toEqual({xp: undefined, durationMs: PLAYED_MS, level: {level: 500, first: false, tutorialDone: false}});
        expect(progression.recordWin).not.toHaveBeenCalled();
    });

    it("niveau de saison : passe par la saison, pas par les niveaux", async () => {
        seasonComplete.mockResolvedValueOnce({first: true});
        const data = await finish(c, "joueur", {season: {id: "inconnue", slot: 1}});
        expect(data).toEqual({...paid, rewardMultiplier: 1, season: {slot: 1, world: 1, boss: false, first: true, chest: 0}});
        expect(levels.complete).not.toHaveBeenCalled();
        expect(progression.recordWin).toHaveBeenCalledExactlyOnceWith("joueur", c.code, c.win.xp, saved, c.win.credits);
    });
});

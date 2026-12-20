import type {Kysely} from "kysely";
import type {DB} from "../db/schema.js";
import {createDb} from "../db/kysely.js";
import {pool} from "../db/pool.js";
import {isDailyOver, PuzzleStore, type PuzzleOptions, resumeClock, shownTime, type StoredPuzzle} from "./PuzzleStore.js";
import {isPuzzleGame, PUZZLE_GAMES, type PuzzleGameCode, puzzleView, startPuzzle, storeOf} from "./puzzleGames.js";
import {GRID_GAMES, type GridGameCode} from "./gridGames.js";

/*
 * Parties de puzzle en cours gardées en base (table puzzle_saves) : le temps passé et l'état de la partie survivent à
 * un redémarrage du serveur, à une longue absence et à un changement d'appareil.
 * - openPuzzle : lance un défi ou un niveau, ou redonne la partie déjà commencée par le joueur (même identifiant, même temps)
 * - find : partie en mémoire, sinon remise en mémoire depuis la base
 * - save : enregistre la partie (à chaque signal de la page de jeu)
 * Une partie terminée est effacée (PuzzleStore.onFinished).
 */

const KEEP_DAYS = 30;
const CODES: PuzzleGameCode[] = [...PUZZLE_GAMES, ...Object.keys(GRID_GAMES) as GridGameCode[]];

let database: Kysely<DB> | null = null;
const db = () => (database ??= createDb(pool));

// Set et Map (Démineur) n'existent pas en JSON
export const packState = (value: unknown): string => JSON.stringify(value, (_key, v: unknown) =>
    v instanceof Set ? {$set: [...v]} : v instanceof Map ? {$map: [...v]} : v);
export const unpackState = (json: string): unknown => JSON.parse(json, (_key, v: unknown) => {
    if (v && typeof v === "object") {
        if ("$set" in v) return new Set(v.$set as unknown[]);
        if ("$map" in v) return new Map(v.$map as [unknown, unknown][]);
    }
    return v;
});

// Écritures d'une même partie l'une après l'autre : un enregistrement ne doit pas passer après l'effacement
const queues = new Map<string, Promise<unknown>>();
function inOrder<T>(gameId: string, run: () => Promise<T>): Promise<T> {
    const next = (queues.get(gameId) ?? Promise.resolve()).catch(() => undefined).then(run);
    queues.set(gameId, next);
    const clear = () => {
        if (queues.get(gameId) === next) queues.delete(gameId);
    };
    next.then(clear, clear);
    return next;
}

export type FoundPuzzle = { code: PuzzleGameCode; game: StoredPuzzle<unknown> };

function inMemory(gameId: string): FoundPuzzle | undefined {
    for (const code of CODES) {
        const game = storeOf(code).get(gameId);
        if (game) return {code, game};
    }
    return undefined;
}

const isFinished = (gameId: string) => CODES.some(code => storeOf(code).getFinished(gameId));

export const puzzleSaves = {
    async find(gameId: string): Promise<FoundPuzzle | undefined> {
        const known = inMemory(gameId);
        if (known || isFinished(gameId)) return known;
        return inOrder(gameId, async () => {
            const row = await db().selectFrom("puzzle_saves").selectAll().where("game_id", "=", gameId).executeTakeFirst();
            if (!row || !isPuzzleGame(row.game_code)) return undefined;
            // remise en mémoire par une autre requête pendant la lecture
            const already = inMemory(gameId);
            if (already) return already;
            const state = unpackState(JSON.stringify(row.state)) as Pick<StoredPuzzle<unknown>, "puzzle" | "cluesCount" | "daily" | "level" | "season">;
            const game: StoredPuzzle<unknown> = {
                ...state, createdAt: row.created_at.getTime(), playedMs: Number(row.played_ms), seenAt: row.seen_at.getTime(), paused: row.paused,
                ...(row.user_id ? {userId: row.user_id} : {}), ...(row.slot ? {slot: row.slot} : {}),
            };
            if (isDailyOver(game)) return undefined;
            storeOf(row.game_code).restore(gameId, game);
            return inMemory(gameId);
        });
    },

    save(gameId: string, {code, game}: FoundPuzzle): Promise<void> {
        return inOrder(gameId, async () => {
            // terminée entre-temps
            if (isFinished(gameId)) return;
            const {puzzle, cluesCount, daily, level, season} = game;
            const row = {
                user_id: game.userId ?? null, state: packState({puzzle, cluesCount, daily, level, season}),
                played_ms: Math.round(game.playedMs), seen_at: new Date(game.seenAt), paused: game.paused,
            };
            await db().insertInto("puzzle_saves")
                .values({...row, game_id: gameId, game_code: code, slot: game.slot ?? null, created_at: new Date(game.createdAt)})
                .onConflict(oc => oc.column("game_id").doUpdateSet(row))
                .execute();
        });
    },

    // Partie déjà commencée par le joueur pour ce défi ou ce niveau
    async findSlot(userId: string, slot: string): Promise<(FoundPuzzle & { gameId: string }) | undefined> {
        const row = await db().selectFrom("puzzle_saves").select("game_id")
            .where("user_id", "=", userId).where("slot", "=", slot).executeTakeFirst();
        const found = row && await puzzleSaves.find(row.game_id);
        return found && {...found, gameId: row.game_id};
    },

    // Parties abandonnées depuis longtemps, et défis des jours passés
    async purge(): Promise<void> {
        const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        await db().deleteFrom("puzzle_saves").where(eb => eb.or([
            eb("seen_at", "<", daysAgo(KEEP_DAYS)),
            eb.and([eb("slot", "like", "daily:%"), eb("created_at", "<", daysAgo(2))]),
        ])).execute();
    },
};

PuzzleStore.onFinished = gameId => {
    inOrder(gameId, () => db().deleteFrom("puzzle_saves").where("game_id", "=", gameId).execute())
        .catch(err => console.error("[puzzles] effacement", err));
};

// Ménage au démarrage, puis une fois par jour
export function startPuzzleSavesCleanup(): void {
    const run = () => void puzzleSaves.purge().catch(err => console.error("[puzzles] ménage", err));
    run();
    setInterval(run, 24 * 60 * 60 * 1000).unref();
}

export type OpenedPuzzle = { gameId: string; grid: unknown; elapsedMs: number; resumed: boolean };

/*
 * Lance un défi ou un niveau. Joueur connecté : s'il l'a déjà commencé (même sur un autre appareil), il retrouve sa partie
 * et son temps. `slot` dit de quel défi ou niveau il s'agit. Invité : toujours une nouvelle partie.
 */
export async function openPuzzle(
    code: PuzzleGameCode, puzzle: unknown, options: PuzzleOptions & { aid?: number }, userId: string | undefined, slot: string,
): Promise<OpenedPuzzle> {
    if (!userId) return {...startPuzzle(code, puzzle, options), elapsedMs: 0, resumed: false};

    const resume = async (): Promise<OpenedPuzzle | undefined> => {
        const saved = await puzzleSaves.findSlot(userId, slot);
        if (!saved) return undefined;
        resumeClock(saved.game);
        return {gameId: saved.gameId, grid: puzzleView(code, saved.game.puzzle), elapsedMs: shownTime(saved.game), resumed: true};
    };

    const before = await resume();
    if (before) return before;
    const {gameId, grid} = startPuzzle(code, puzzle, {...options, userId, slot});
    try {
        await puzzleSaves.save(gameId, {code, game: storeOf(code).get(gameId)!});
    } catch (err) {
        // Deux lancements en même temps : la base n'en garde qu'un, c'est lui que le joueur reçoit
        storeOf(code).discard(gameId);
        const other = await resume();
        if (!other) throw err;
        return other;
    }
    return {gameId, grid, elapsedMs: 0, resumed: false};
}

import {randomUUID} from "node:crypto";
import {dailyDate} from "../utils/dailyDate.js";

/*
 * Mémorise en mémoire les grilles générées par le serveur (Sudoku, Binero...).
 * La validation n'accepte qu'une solution d'une grille connue, et une seule fois :
 * impossible d'envoyer une grille "maison" ou de rejouer la même victoire.
 *
 * Une partie gagnée (supprimée) reste lisible 24 h avec getFinished : on peut en envoyer la grille
 * à un ami (défi entre amis), sans pouvoir la valider une deuxième fois.
 *
 * Les parties en cours sont aussi enregistrées en base (voir puzzleSaves.ts) : elles survivent à un redémarrage du
 * serveur et à une longue absence, avec leur temps.
 *
 * Chrono d'une partie : seul le temps passé sur la grille compte. La page de jeu se signale toutes les 15 s tant
 * qu'elle est affichée et prévient quand le joueur la quitte (POST /puzzles/:gameId/clock).
 * - playedMs : temps compté jusqu'à seenAt (dernier signal) ; paused : le joueur a quitté la page
 * - resumeClock / pauseClock : signal reçu. Sans nouvelles depuis longtemps (navigateur fermé d'un coup), l'absence
 *   ne compte que pour MAX_GAP_MS
 * - finalTime : temps officiel, à la validation. Tout ce qui suit le dernier signal compte, même en pause : couper les
 *   signaux pour arrêter le chrono ne sert à rien
 */

export type SeasonLevelRef = { id: string; slot: number };

export type StoredPuzzle<P> = {
    puzzle: P;
    // Date du défi du jour si la partie en est un (AAAA-MM-JJ), sinon absent
    daily?: string;
    // Numéro du niveau si la partie en est un (mode Niveaux), sinon absent
    level?: number;
    // Niveau de saison si la partie en est un (voir utils/seasonLevels.ts), sinon absent
    season?: SeasonLevelRef;
    cluesCount: number;
    createdAt: number;
    // Joueur connecté à qui est la partie : lui seul peut la reprendre ou la valider (absent : invité)
    userId?: string;
    // Ce que joue la partie (« daily:SUDOKU:2026-12-20 ») : une seule partie en cours par joueur et par `slot`
    slot?: string;
    playedMs: number;
    seenAt: number;
    paused: boolean;
};

export type PuzzleOptions = { daily?: string; level?: number; season?: SeasonLevelRef; userId?: string; slot?: string };

// Trou le plus long compté entre deux signaux de la page de jeu
export const MAX_GAP_MS = 45_000;

type Clock = Pick<StoredPuzzle<unknown>, "playedMs" | "seenAt" | "paused">;

// Temps à afficher (partie à reprendre)
export const shownTime = (game: Clock, now = Date.now()): number =>
    game.playedMs + (game.paused ? 0 : Math.min(Math.max(0, now - game.seenAt), MAX_GAP_MS));

// Temps officiel d'une partie qui se termine
export const finalTime = (game: Clock, now = Date.now()): number => game.playedMs + Math.max(0, now - game.seenAt);

function signal(game: Clock, paused: boolean, now: number): void {
    game.playedMs = shownTime(game, now);
    game.seenAt = now;
    game.paused = paused;
}

export const resumeClock = (game: Clock, now = Date.now()) => signal(game, false, now);
export const pauseClock = (game: Clock, now = Date.now()) => signal(game, true, now);

// Un défi du jour ne se termine plus une fois son jour passé (sauf dans les 6 h qui suivent son lancement)
export const isDailyOver = (game: { daily?: string; createdAt: number }, now = Date.now()): boolean =>
    game.daily !== undefined && game.daily !== dailyDate(new Date(now)) && now - game.createdAt > GAME_TTL_MS;

// Partie oubliée de la mémoire après 6 h sans y toucher (elle reste en base)
const GAME_TTL_MS = 6 * 60 * 60 * 1000;
const FINISHED_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const MAX_GAMES = 10_000;

// usedAt : dernière utilisation de la partie en mémoire
type InMemory<P> = StoredPuzzle<P> & { usedAt: number };

export class PuzzleStore<P> {
    // Prévenu quand une partie est terminée (puzzleSaves.ts l'efface de la base)
    static onFinished: (gameId: string) => void = () => undefined;

    private games = new Map<string, InMemory<P>>();
    // Parties terminées : grille gardée 24 h (défier un ami avec la même grille)
    private finished = new Map<string, StoredPuzzle<P> & { finishedAt: number }>();

    // cluesCount : nombre de chiffres donnés au départ (sert au calcul de l'XP)
    create(puzzle: P, cluesCount: number, options: PuzzleOptions = {}): string {
        const gameId = randomUUID();
        const now = Date.now();
        this.restore(gameId, {puzzle, cluesCount, createdAt: now, playedMs: 0, seenAt: now, paused: false, ...options});
        return gameId;
    }

    // Remet en mémoire une partie enregistrée en base
    restore(gameId: string, game: StoredPuzzle<P>): void {
        this.purgeExpired();
        // Map garde l'ordre d'insertion : on supprime la plus ancienne si on est plein
        if (this.games.size >= MAX_GAMES) {
            const oldest = this.games.keys().next().value;
            if (oldest) this.games.delete(oldest);
        }
        this.games.set(gameId, {...game, usedAt: Date.now()});
    }

    get(gameId: string): StoredPuzzle<P> | undefined {
        const game = this.games.get(gameId);
        if (!game) return undefined;
        const now = Date.now();
        if (this.isExpired(game, now)) {
            this.games.delete(gameId);
            return undefined;
        }
        game.usedAt = now;
        return game;
    }

    // Partie lancée pour rien : oubliée sans être comptée comme terminée
    discard(gameId: string): void {
        this.games.delete(gameId);
    }

    // Partie terminée : elle ne peut plus être validée, mais sa grille reste lisible 24 h (getFinished)
    delete(gameId: string): void {
        const game = this.games.get(gameId);
        this.games.delete(gameId);
        if (!game) return;
        PuzzleStore.onFinished(gameId);
        if (this.finished.size >= MAX_GAMES) {
            const oldest = this.finished.keys().next().value;
            if (oldest) this.finished.delete(oldest);
        }
        this.finished.set(gameId, {...game, finishedAt: Date.now()});
    }

    // Grille d'une partie terminée depuis moins de 24 h
    getFinished(gameId: string): StoredPuzzle<P> | undefined {
        const game = this.finished.get(gameId);
        if (game && Date.now() - game.finishedAt > FINISHED_TTL_MS) {
            this.finished.delete(gameId);
            return undefined;
        }
        return game;
    }

    private isExpired(game: InMemory<P>, now: number): boolean {
        return now - game.usedAt > GAME_TTL_MS || isDailyOver(game, now);
    }

    private purgeExpired(): void {
        const now = Date.now();
        for (const [id, game] of this.games) {
            if (this.isExpired(game, now)) this.games.delete(id);
        }
        for (const [id, game] of this.finished) {
            if (now - game.finishedAt > FINISHED_TTL_MS) this.finished.delete(id);
        }
    }
}

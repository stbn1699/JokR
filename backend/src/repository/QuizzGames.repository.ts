import {sql, type Kysely} from "kysely";
import type {DB} from "../db/schema.js";
import {lightStreak} from "./Streak.repository.js";
import {type Answer, type DuelQuestion, pointsFor, ROUNDS} from "../utils/quizzDuel.js";
import {type GameStart, MIN_REWARDED_GAME_MS, type QuizzReward, quizzReward} from "../utils/quizzGames.js";
import {addXp} from "../utils/leveling.js";
import {addSeasonXp} from "./Seasons.repository.js";
import {type AttackQuestion, attackReward, attackValid} from "../utils/quizzAttack.js";

// Question d'une partie enregistrée : son thème d'origine et sa catégorie (au moment de la partie)
type GameQuestion = DuelQuestion & { key: string; topic: string; category: string };

/*
 * Parties et réponses du Quizz, pour les statistiques (tables quizz_games, quizz_answers ; voir utils/quizzGames.ts).
 * Toutes les parties y passent, solo comme duels (au hasard, entre amis, en direct), finies ou non.
 */
export class QuizzGamesRepository {
    constructor(private db: Kysely<DB>) {
    }

    /*
     * Nouvelle partie. sources : thème d'origine et catégorie de chaque question, vérifiés par la route.
     * Un duel donné doit être un duel du joueur (sinon la partie est enregistrée sans lui).
     */
    async start(userId: string, game: GameStart, sources: { topic: string; category: string }[]): Promise<string> {
        let duelId = game.duelId;
        if (duelId) {
            const own = await this.db.selectFrom("quizz_duels").select("id").where("id", "=", duelId)
                .where(eb => eb.or([eb("challenger_id", "=", userId), eb("opponent_id", "=", userId)])).executeTakeFirst();
            if (!own) duelId = null;
        }
        const questions: GameQuestion[] = game.questions.map((q, i) => ({...q, ...sources[i]!}));
        const row = await this.db.insertInto("quizz_games").values({
            user_id: userId, mode: game.mode, duel_id: duelId, topic_id: game.topicId, questions: JSON.stringify(questions),
        }).returning("id").executeTakeFirstOrThrow();
        return row.id;
    }

    // Duel créé à la fin de la partie (joué en premier) : la partie lui est rattachée
    async linkDuel(gameId: string, userId: string, duelId: string): Promise<void> {
        await this.db.updateTable("quizz_games").set({duel_id: duelId})
            .where("id", "=", gameId).where("user_id", "=", userId).where("duel_id", "is", null).execute();
    }

    /*
     * Réponse à la question `round` (dans l'ordre, une fois chacune) ; false si elle n'est pas attendue.
     * Dernière réponse : la partie est finie et sa récompense versée (voir quizzReward) ; renvoyée avec la
     * progression du joueur (null si la partie ne rapporte rien).
     */
    async answer(gameId: string, userId: string, round: number, answer: Answer): Promise<false | { reward: QuizzReward | null }> {
        return this.db.transaction().execute(async trx => {
            const game = await trx.selectFrom("quizz_games").select(["mode", "topic_id", "questions", "answered", "score", "created_at"])
                .where("id", "=", gameId).where("user_id", "=", userId).forUpdate().executeTakeFirst();
            if (!game || game.answered !== round || round >= ROUNDS) return false;
            const q = (game.questions as GameQuestion[])[round]!;
            const points = pointsFor(answer, q, round);
            await trx.insertInto("quizz_answers").values({
                game_id: gameId, round, user_id: userId, mode: game.mode, question_key: q.key, question: q.question,
                topic_id: q.topic, category: q.category, mix_id: q.topic === game.topic_id ? null : game.topic_id,
                picked: answer.index, correct: answer.index === q.correct, ms: answer.ms, points,
            }).execute();
            await trx.updateTable("quizz_games").set(eb => ({
                answered: eb("answered", "+", 1), score: eb("score", "+", points),
                ...round === ROUNDS - 1 ? {finished_at: new Date()} : {},
            })).where("id", "=", gameId).execute();
            if (round !== ROUNDS - 1) return {reward: null};
            await lightStreak(trx, userId);

            const reward = quizzReward(game.score + points);
            const lasted = Date.now() - new Date(game.created_at).getTime();
            if (lasted < MIN_REWARDED_GAME_MS || (reward.xp === 0 && reward.credits === 0)) return {reward: null};
            const user = await trx.selectFrom("users").select(["user_level", "user_xp"])
                .where("id", "=", userId).forUpdate().executeTakeFirst();
            if (!user) return {reward: null};
            const next = addXp(user.user_level, user.user_xp, reward.xp);
            await trx.updateTable("users")
                .set(eb => ({credits: eb("credits", "+", reward.credits), user_level: next.level, user_xp: next.xp}))
                .where("id", "=", userId).execute();
            await addSeasonXp(trx, userId, reward.xp);
            return {reward};
        });
    }

    // Record solo du joueur sur un thème (ou un mélange) : meilleur score et nombre de parties finies
    async soloRecord(userId: string, topicId: string): Promise<{ best: number; games: number }> {
        const row = await this.db.selectFrom("quizz_games")
            .select([sql<number>`coalesce(max(score), 0)::int`.as("best"), sql<number>`count(*)::int`.as("games")])
            .where("user_id", "=", userId).where("topic_id", "=", topicId).where("mode", "=", "solo")
            .where("finished_at", "is not", null).executeTakeFirstOrThrow();
        return {best: row.best, games: row.games};
    }

    // ---------- Time attack (utils/quizzAttack.ts)

    // Nouvelle partie de time attack : la clé de la sélection (record) et les questions tirées, avec leur catégorie
    async startAttack(userId: string, key: string, questions: (AttackQuestion & { category: string })[]): Promise<string> {
        const row = await this.db.insertInto("quizz_games").values({
            user_id: userId, mode: "attack", duel_id: null, topic_id: key, questions: JSON.stringify(questions),
        }).returning("id").executeTakeFirstOrThrow();
        return row.id;
    }

    /*
     * Réponse à la question `round` d'un time attack (dans l'ordre, une fois chacune), tant que la partie est
     * ouverte (ATTACK_MS plus la marge depuis son début). false si elle n'est pas attendue.
     */
    async answerAttack(gameId: string, userId: string, round: number, answer: Answer, maxMs: number): Promise<boolean> {
        return this.db.transaction().execute(async trx => {
            const game = await trx.selectFrom("quizz_games").select(["topic_id", "questions", "answered", "created_at", "finished_at"])
                .where("id", "=", gameId).where("user_id", "=", userId).where("mode", "=", "attack").forUpdate().executeTakeFirst();
            const questions = game?.questions as GameQuestion[] | undefined;
            if (!game || !questions || game.finished_at || game.answered !== round || round >= questions.length) return false;
            if (Date.now() - new Date(game.created_at).getTime() > maxMs) return false;
            const q = questions[round]!;
            const correct = answer.index === q.correct;
            await trx.insertInto("quizz_answers").values({
                game_id: gameId, round, user_id: userId, mode: "attack", question_key: q.key, question: q.question,
                topic_id: q.topic, category: q.category, mix_id: q.topic === game.topic_id ? null : game.topic_id,
                picked: answer.index, correct, ms: Math.min(answer.ms, 70_000), points: correct ? 1 : 0,
            }).execute();
            await trx.updateTable("quizz_games").set(eb => ({answered: eb("answered", "+", 1), score: eb("score", "+", correct ? 1 : 0)}))
                .where("id", "=", gameId).execute();
            return true;
        });
    }

    /*
     * Fin d'un time attack : la partie compte (record, flamme, récompense) si sa durée est dans les règles
     * (attackValid). null si la partie n'existe pas ou est déjà finie.
     */
    async finishAttack(gameId: string, userId: string): Promise<{ score: number; valid: boolean; best: number; reward: QuizzReward | null } | null> {
        return this.db.transaction().execute(async trx => {
            const game = await trx.selectFrom("quizz_games").select(["topic_id", "answered", "score", "created_at", "finished_at"])
                .where("id", "=", gameId).where("user_id", "=", userId).where("mode", "=", "attack").forUpdate().executeTakeFirst();
            if (!game || game.finished_at) return null;
            const previous = await this.attackRecord(userId, game.topic_id, trx);
            const lasted = Date.now() - new Date(game.created_at).getTime();
            const valid = attackValid(lasted, game.answered - game.score);
            if (!valid) return {score: game.score, valid, best: previous.best, reward: null};
            await trx.updateTable("quizz_games").set({finished_at: new Date()}).where("id", "=", gameId).execute();
            await lightStreak(trx, userId);
            const reward = attackReward(game.score);
            if (reward.xp === 0 && reward.credits === 0) return {score: game.score, valid, best: previous.best, reward: null};
            await this.pay(trx, userId, reward);
            return {score: game.score, valid, best: previous.best, reward};
        });
    }

    // Record de time attack du joueur sur une sélection de thèmes : meilleur score et nombre de parties finies
    async attackRecord(userId: string, key: string, db: Kysely<DB> = this.db): Promise<{ best: number; games: number }> {
        const row = await db.selectFrom("quizz_games")
            .select([sql<number>`coalesce(max(score), 0)::int`.as("best"), sql<number>`count(*)::int`.as("games")])
            .where("user_id", "=", userId).where("topic_id", "=", key).where("mode", "=", "attack")
            .where("finished_at", "is not", null).executeTakeFirstOrThrow();
        return {best: row.best, games: row.games};
    }

    // ---------- Salons multi (services/quizzRooms.ts)

    /*
     * Partie d'un salon finie : enregistrée pour chaque joueur (statistiques, flamme), avec la récompense des parties
     * de Quizz (quizzReward) sur son score. questions : avec leur catégorie ; answers : celles de chaque joueur.
     */
    async saveRoomGame(key: string, questions: GameQuestion[], players: { userId: string; answers: Answer[] }[]): Promise<void> {
        for (const p of players) {
            await this.db.transaction().execute(async trx => {
                const points = p.answers.map((a, round) => pointsFor(a, questions[round]!, round, questions.length));
                const score = points.reduce((a, b) => a + b, 0);
                const game = await trx.insertInto("quizz_games").values({
                    user_id: p.userId, mode: "room", duel_id: null, topic_id: key, questions: JSON.stringify(questions),
                    answered: p.answers.length, score, finished_at: new Date(),
                }).returning("id").executeTakeFirstOrThrow();
                if (p.answers.length > 0) {
                    await trx.insertInto("quizz_answers").values(p.answers.map((a, round) => {
                        const q = questions[round]!;
                        return {
                            game_id: game.id, round, user_id: p.userId, mode: "room", question_key: q.key, question: q.question,
                            topic_id: q.topic, category: q.category, mix_id: q.topic === key ? null : key,
                            picked: a.index, correct: a.index === q.correct, ms: Math.min(a.ms, 70_000), points: points[round]!,
                        };
                    })).execute();
                }
                await lightStreak(trx, p.userId);
                const reward = quizzReward(score);
                if (reward.xp > 0 || reward.credits > 0) await this.pay(trx, p.userId, reward);
            });
        }
    }

    private async pay(trx: Kysely<DB>, userId: string, reward: QuizzReward): Promise<void> {
        const user = await trx.selectFrom("users").select(["user_level", "user_xp"])
            .where("id", "=", userId).forUpdate().executeTakeFirst();
        if (!user) return;
        const next = addXp(user.user_level, user.user_xp, reward.xp);
        await trx.updateTable("users")
            .set(eb => ({credits: eb("credits", "+", reward.credits), user_level: next.level, user_xp: next.xp}))
            .where("id", "=", userId).execute();
        await addSeasonXp(trx, userId, reward.xp);
    }
}

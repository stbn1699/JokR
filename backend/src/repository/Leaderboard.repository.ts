import {sql, type Kysely} from "kysely";
import type {DB} from "../db/schema.js";
import {ACTIVE_STREAK} from "./Streak.repository.js";
import {seasonLevelOf} from "./Seasons.repository.js";
import {dailyDate} from "../utils/dailyDate.js";
import {SEASON_LEVEL_XP, SEASON_MAX_LEVEL, seasonAt} from "../utils/seasons.js";

export type Ranking = { rank: number; total: number };

/*
 * Classements : XP globale (users), crédits (users) et par jeu (game_stats).
 * Ordre : niveau puis XP décroissants (puis nom, pour départager) ; crédits décroissants pour les crédits ;
 * par jeu : niveaux réussis (mode Niveaux) puis victoires décroissants.
 * `members` (filtre « Amis ») : seulement ces joueurs, chacun avec sa place dans le classement complet
 * (rank, ex aequo compris), sans limite de 20.
 */
export const MEMBERS_LIMIT = 200;

// Niveaux réussis par le joueur de cette ligne de game_stats, dans ce jeu (0 pour un jeu sans mode Niveaux)
const LEVELS_DONE = sql<number>`(select count(*)::int from puzzle_level_progress p
    where p.user_id = game_stats.user_id and p.game_code = game_stats.game_code)`;

/*
 * Quizz : points cumulés sur les parties finies (solo et duels), puis nombre de parties (moins = mieux, à points égaux),
 * avec les duels gagnés. Une ligne par joueur qui a fini au moins une partie ; rank : place, ex aequo compris.
 */
const quizzBoard = () => sql`(select users.id, users.username, users.avatar, users.user_level as "userLevel",
        ${seasonLevelOf("users.id")} as "seasonLevel",
        users.user_level as level, users.user_xp as xp, ${ACTIVE_STREAK} as streak,
        g.points, g.games, coalesce(w.wins, 0)::int as "duelsWon",
        rank() over (order by g.points desc, g.games asc)::int as rank
    from (select user_id, sum(score)::int as points, count(*)::int as games
          from quizz_games where finished_at is not null group by user_id) g
    join users on users.id = g.user_id
    left join (select winner as user_id, count(*)::int as wins
               from (select case when challenger_score > opponent_score then challenger_id
                                 when opponent_score > challenger_score then opponent_id end as winner
                     from quizz_duels where finished_at is not null) d
               where winner is not null group by winner) w on w.user_id = g.user_id)`;

/*
 * Saison en cours : XP gagnée pendant la saison (elle donne le niveau de saison), puis niveaux d'hiver réussis.
 * Une ligne par joueur qui a gagné de l'XP cette saison ; rank : place, ex aequo compris.
 */
const seasonBoard = (seasonId: string) => sql`(select users.id, users.username, users.avatar, users.user_level as "userLevel",
        least(${SEASON_MAX_LEVEL}, 1 + sp.xp / ${SEASON_LEVEL_XP})::int as "seasonLevel",
        least(${SEASON_MAX_LEVEL}, 1 + sp.xp / ${SEASON_LEVEL_XP})::int as level,
        sp.xp, ${ACTIVE_STREAK} as streak, coalesce(l.done, 0)::int as levels,
        rank() over (order by sp.xp desc, coalesce(l.done, 0) desc)::int as rank
    from season_progress sp
    join users on users.id = sp.user_id
    left join (select user_id, count(*)::int as done from season_level_progress
               where season_id = ${seasonId} group by user_id) l on l.user_id = sp.user_id
    where sp.season_id = ${seasonId} and sp.xp > 0)`;

type SeasonRow = {
    id: string; username: string; avatar: string; userLevel: number; seasonLevel: number; level: number; xp: number; streak: number;
    levels: number; rank: number;
};

type QuizzRow = {
    id: string; username: string; avatar: string; userLevel: number; seasonLevel: number | null; level: number; xp: number; streak: number;
    points: number; games: number; duelsWon: number; rank: number;
};

export class LeaderboardRepository {
    constructor(private db: Kysely<DB>) {
    }

    // Classement de la saison en cours (vide entre deux saisons)
    async topSeason(limit: number, members?: string[], today: string = dailyDate()) {
        const season = seasonAt(today);
        if (!season) return [];
        const filter = members ? sql`where s.id in (${sql.join(members)})` : sql``;
        const {rows} = await sql<SeasonRow>`select * from ${seasonBoard(season.id)} s ${filter}
            order by s.rank, s.username limit ${members ? MEMBERS_LIMIT : limit}`.execute(this.db);
        return rows;
    }

    // Place d'un joueur au classement de la saison (null entre deux saisons, ou sans XP cette saison)
    async seasonRankOf(userId: string, today: string = dailyDate()): Promise<(Ranking & { level: number; xp: number; levels: number }) | null> {
        const season = seasonAt(today);
        if (!season) return null;
        const {rows} = await sql<SeasonRow & { total: number }>`select * from
            (select *, (count(*) over ())::int as total from ${seasonBoard(season.id)} s) t where t.id = ${userId}`.execute(this.db);
        const me = rows[0];
        return me ? {rank: me.rank, total: me.total, level: me.level, xp: me.xp, levels: me.levels} : null;
    }

    async topQuizz(limit: number, members?: string[]) {
        const filter = members ? sql`where q.id in (${sql.join(members)})` : sql``;
        const {rows} = await sql<QuizzRow>`select * from ${quizzBoard()} q ${filter}
            order by q.rank, q.username limit ${members ? MEMBERS_LIMIT : limit}`.execute(this.db);
        return rows;
    }

    // Place d'un joueur au classement du Quizz (null s'il n'a fini aucune partie)
    async quizzRankOf(userId: string): Promise<(Ranking & { level: number; points: number; games: number; duelsWon: number }) | null> {
        const {rows} = await sql<QuizzRow & { total: number }>`select * from
            (select *, (count(*) over ())::int as total from ${quizzBoard()} q) t where t.id = ${userId}`.execute(this.db);
        const me = rows[0];
        return me ? {rank: me.rank, total: me.total, level: me.userLevel, points: me.points, games: me.games, duelsWon: me.duelsWon} : null;
    }

    async topXp(limit: number, members?: string[]) {
        if (members) {
            return this.db
                .selectFrom(eb => eb.selectFrom("users")
                    .select(["id", "username", "avatar", "user_level as level", "user_level as userLevel", seasonLevelOf("users.id").as("seasonLevel"), "user_xp as xp", ACTIVE_STREAK.as("streak"),
                        sql<number>`rank() over (order by user_level desc, user_xp desc)`.as("rank")])
                    .as("r"))
                .selectAll()
                .where("id", "in", members)
                .orderBy("rank").orderBy("username")
                .limit(MEMBERS_LIMIT)
                .execute();
        }
        return this.db
            .selectFrom("users")
            .select(["username", "avatar", "user_level as level", "user_level as userLevel", seasonLevelOf("users.id").as("seasonLevel"), "user_xp as xp", ACTIVE_STREAK.as("streak")])
            .orderBy("user_level", "desc")
            .orderBy("user_xp", "desc")
            .orderBy("username", "asc")
            .limit(limit)
            .execute();
    }

    // Place d'un joueur au classement XP (null s'il n'existe pas)
    async xpRankOf(userId: string): Promise<(Ranking & { level: number; xp: number }) | null> {
        const me = await this.db
            .selectFrom("users")
            .select(["user_level", "user_xp"])
            .where("id", "=", userId)
            .executeTakeFirst();
        if (!me) return null;

        const row = await this.db
            .selectFrom("users")
            .select(eb => [
                eb.fn.countAll<string>().as("total"),
                eb.fn.count<string>("id").filterWhere(eb.or([
                    eb("user_level", ">", me.user_level),
                    eb.and([eb("user_level", "=", me.user_level), eb("user_xp", ">", me.user_xp)]),
                ])).as("ahead"),
            ])
            .executeTakeFirstOrThrow();
        return {rank: Number(row.ahead) + 1, total: Number(row.total), level: me.user_level, xp: me.user_xp};
    }

    async topCredits(limit: number, members?: string[]) {
        if (members) {
            return this.db
                .selectFrom(eb => eb.selectFrom("users")
                    .select(["id", "username", "avatar", "user_level as level", "user_level as userLevel", seasonLevelOf("users.id").as("seasonLevel"), "user_xp as xp", ACTIVE_STREAK.as("streak"), "credits",
                        sql<number>`rank() over (order by credits desc)`.as("rank")])
                    .as("r"))
                .selectAll()
                .where("id", "in", members)
                .orderBy("rank").orderBy("username")
                .limit(MEMBERS_LIMIT)
                .execute();
        }
        return this.db
            .selectFrom("users")
            .select(["username", "avatar", "user_level as level", "user_level as userLevel", seasonLevelOf("users.id").as("seasonLevel"), "user_xp as xp", ACTIVE_STREAK.as("streak"), "credits"])
            .orderBy("credits", "desc")
            .orderBy("username", "asc")
            .limit(limit)
            .execute();
    }

    // Place d'un joueur au classement des crédits (null s'il n'existe pas)
    async creditsRankOf(userId: string): Promise<(Ranking & { level: number; credits: number }) | null> {
        const me = await this.db
            .selectFrom("users")
            .select(["user_level", "credits"])
            .where("id", "=", userId)
            .executeTakeFirst();
        if (!me) return null;

        const row = await this.db
            .selectFrom("users")
            .select(eb => [
                eb.fn.countAll<string>().as("total"),
                eb.fn.count<string>("id").filterWhere("credits", ">", me.credits).as("ahead"),
            ])
            .executeTakeFirstOrThrow();
        return {rank: Number(row.ahead) + 1, total: Number(row.total), level: me.user_level, credits: me.credits};
    }

    // Flamme : séries encore en vie, la plus longue d'abord (ex aequo : même place)
    async topStreak(limit: number, members?: string[]) {
        let query = this.db
            .selectFrom(eb => eb.selectFrom("users")
                .select(["id", "username", "avatar", "user_level as level", "user_level as userLevel", seasonLevelOf("users.id").as("seasonLevel"), "user_xp as xp",
                    "streak_best as streakBest", ACTIVE_STREAK.as("streak"),
                    sql<number>`rank() over (order by ${ACTIVE_STREAK} desc)`.as("rank")])
                .as("r"))
            .selectAll()
            .where("streak", ">", 0);
        if (members) query = query.where("id", "in", members);
        return query.orderBy("rank").orderBy("username").limit(members ? MEMBERS_LIMIT : limit).execute();
    }

    // Place d'un joueur au classement de la flamme (null s'il n'a pas de série en cours)
    async streakRankOf(userId: string): Promise<(Ranking & { level: number; streak: number; streakBest: number }) | null> {
        const me = await this.db
            .selectFrom("users")
            .select(["user_level", "streak_best", ACTIVE_STREAK.as("streak")])
            .where("id", "=", userId)
            .executeTakeFirst();
        if (!me || me.streak <= 0) return null;

        const row = await this.db
            .selectFrom(eb => eb.selectFrom("users").select(ACTIVE_STREAK.as("streak")).as("s"))
            .select(eb => [
                eb.fn.countAll<string>().filterWhere("streak", ">", 0).as("total"),
                eb.fn.countAll<string>().filterWhere("streak", ">", me.streak).as("ahead"),
            ])
            .executeTakeFirstOrThrow();
        return {rank: Number(row.ahead) + 1, total: Number(row.total), level: me.user_level, streak: me.streak, streakBest: me.streak_best};
    }

    async topGame(gameCode: string, limit: number, members?: string[]) {
        if (members) {
            return this.db
                .selectFrom(eb => eb.selectFrom("game_stats")
                    .innerJoin("users", "users.id", "game_stats.user_id")
                    .select([
                        "users.id", "users.username", "users.avatar", "users.user_level as userLevel", seasonLevelOf("users.id").as("seasonLevel"), ACTIVE_STREAK.as("streak"),
                        "game_stats.game_level as level", "game_stats.game_xp as xp", "game_stats.games_won as gamesWon",
                        LEVELS_DONE.as("levels"),
                        sql<number>`rank() over (order by ${LEVELS_DONE} desc, game_stats.games_won desc)`.as("rank"),
                    ])
                    .where("game_stats.game_code", "=", gameCode)
                    .as("r"))
                .selectAll()
                .where("id", "in", members)
                .orderBy("rank").orderBy("username")
                .limit(MEMBERS_LIMIT)
                .execute();
        }
        return this.db
            .selectFrom("game_stats")
            .innerJoin("users", "users.id", "game_stats.user_id")
            .select([
                "users.username",
                "users.avatar",
                // niveau global (contour de l'icône), à côté du niveau sur ce jeu
                "users.user_level as userLevel", seasonLevelOf("users.id").as("seasonLevel"), ACTIVE_STREAK.as("streak"),
                "game_stats.game_level as level",
                "game_stats.game_xp as xp",
                "game_stats.games_won as gamesWon",
                LEVELS_DONE.as("levels"),
            ])
            .where("game_stats.game_code", "=", gameCode)
            .orderBy(LEVELS_DONE, "desc")
            .orderBy("game_stats.games_won", "desc")
            .orderBy("users.username", "asc")
            .limit(limit)
            .execute();
    }

    // Place d'un joueur au classement d'un jeu (null s'il n'y a jamais gagné)
    async gameRankOf(userId: string, gameCode: string): Promise<(Ranking & { level: number; xp: number; gamesWon: number; levels: number }) | null> {
        const me = await this.db
            .selectFrom("game_stats")
            .select(["game_level", "game_xp", "games_won", LEVELS_DONE.as("levels")])
            .where("user_id", "=", userId)
            .where("game_code", "=", gameCode)
            .executeTakeFirst();
        if (!me) return null;

        // devant lui : plus de niveaux réussis, ou autant et plus de victoires
        const row = await this.db
            .selectFrom(eb => eb.selectFrom("game_stats")
                .select(["games_won", LEVELS_DONE.as("levels")])
                .where("game_code", "=", gameCode)
                .as("s"))
            .select(eb => [
                eb.fn.countAll<string>().as("total"),
                eb.fn.countAll<string>().filterWhere(eb.or([
                    eb("levels", ">", me.levels),
                    eb.and([eb("levels", "=", me.levels), eb("games_won", ">", me.games_won)]),
                ])).as("ahead"),
            ])
            .executeTakeFirstOrThrow();
        return {
            rank: Number(row.ahead) + 1,
            total: Number(row.total),
            level: me.game_level,
            xp: me.game_xp,
            gamesWon: me.games_won,
            levels: me.levels,
        };
    }
}

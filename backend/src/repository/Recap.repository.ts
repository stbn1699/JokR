import {type Kysely, type RawBuilder, sql} from "kysely";
import type {DB} from "../db/schema.js";
import {
    bestDaily, favouriteHour, longestStreak, possibleDays, type Recap, RECAP_DATA_START, RECAP_GIFT, RECAP_LAST_DAY, RECAP_MIN,
    RECAP_OPENING, RECAP_START, RECAP_YEAR, recapJoker,
} from "../utils/recap.js";

const TZ = sql.lit("Europe/Paris");
const midnight = (date: string) => sql`(${sql.lit(date)}::timestamp at time zone ${TZ})`;

// Seule l'année du récap compte : du 1er janvier au 1er janvier suivant (non compris), minuit heure de Paris.
// Toutes les requêtes passent par là, pour que ce qui est joué en janvier n'entre jamais dans le récap.
const inYear = (column: RawBuilder<unknown>) => sql<boolean>`(${column} >= ${midnight(RECAP_START)} and ${column} < ${midnight(RECAP_OPENING)})`;
const day = (column: RawBuilder<unknown>) => sql<string>`(${column} at time zone ${TZ})::date::text`;

// Notifications : « ton récap est prêt », et reçu du cadeau (une seule de chaque par joueur et par année)
const REF = String(RECAP_YEAR);

export type RecapGiftResult = { ok: true; credits: number } | { ok: false; reason: "claimed" | "user" };

/*
 * Récap de l'année (voir utils/recap.ts) : tout se calcule à la demande, à partir des lignes du seul joueur qui l'ouvre.
 * Rien n'est enregistré : les tables lues ne changent plus une fois l'année finie.
 */
export class RecapRepository {
    constructor(private db: Kysely<DB>, private topicName: (topicId: string) => Promise<string>) {
    }

    // A joué au moins une fois dans l'année (grille, quizz ou mise)
    async eligible(userId: string): Promise<boolean> {
        const {rows} = await sql<{ ok: boolean }>`select ${this.played(sql`${userId}::uuid`)} as ok`.execute(this.db);
        return rows[0]?.ok === true;
    }

    private played(userId: RawBuilder<unknown>) {
        return sql<boolean>`(
            exists (select 1 from game_results r where r.user_id = ${userId} and ${inYear(sql`r.finished_at`)})
            or exists (select 1 from quizz_games q where q.user_id = ${userId} and ${inYear(sql`q.finished_at`)})
            or exists (select 1 from casino_plays c where c.user_id = ${userId} and ${inYear(sql`c.created_at`)}))`;
    }

    // Cadeau déjà pris
    async giftClaimed(userId: string): Promise<boolean> {
        const row = await this.db.selectFrom("notifications").select("id")
            .where("user_id", "=", userId).where("kind", "=", "recap_gift").where("ref", "=", REF).executeTakeFirst();
        return row !== undefined;
    }

    /*
     * Donne le cadeau, une seule fois : la notification (unique par joueur, sorte et ref) sert de reçu, dans la même
     * transaction que les crédits. La notification « récap prêt » est marquée vue : il vient d'être regardé.
     */
    async claimGift(userId: string): Promise<RecapGiftResult> {
        return this.db.transaction().execute(async trx => {
            const user = await trx.selectFrom("users").select("id").where("id", "=", userId).forUpdate().executeTakeFirst();
            if (!user) return {ok: false, reason: "user"} as const;
            const receipt = await trx.insertInto("notifications")
                .values({user_id: userId, kind: "recap_gift", ref: REF, data: JSON.stringify({year: RECAP_YEAR, credits: RECAP_GIFT}), read_at: new Date()})
                .onConflict(oc => oc.columns(["user_id", "kind", "ref"]).doNothing())
                .returning("id").executeTakeFirst();
            if (!receipt) return {ok: false, reason: "claimed"} as const;
            const {credits} = await trx.updateTable("users").set(eb => ({credits: eb("credits", "+", RECAP_GIFT)}))
                .where("id", "=", userId).returning("credits").executeTakeFirstOrThrow();
            await trx.updateTable("notifications").set({read_at: new Date()})
                .where("user_id", "=", userId).where("kind", "=", "recap_ready").where("ref", "=", REF).where("read_at", "is", null).execute();
            return {ok: true, credits} as const;
        });
    }

    // Prévient d'un coup tous les joueurs qui ont joué dans l'année ; sans effet pour ceux déjà prévenus
    async announce(): Promise<number> {
        const result = await sql`
            insert into notifications (user_id, kind, ref, data)
            select u.id, 'recap_ready', ${REF}, jsonb_build_object('year', ${RECAP_YEAR}::int) from users u
            where ${this.played(sql`u.id`)}
            on conflict (user_id, kind, ref) do nothing`.execute(this.db);
        return Number(result.numAffectedRows ?? 0);
    }

    // Grilles réussies dans l'année par tous les joueurs
    async everyone(): Promise<number> {
        const {rows} = await sql<{ n: number }>`select count(*)::int as n from game_results where ${inYear(sql`finished_at`)}`.execute(this.db);
        return rows[0]?.n ?? 0;
    }

    // Récap d'un joueur ; null si le compte n'existe pas
    async load(userId: string, everyone: number): Promise<Recap | null> {
        const user = await this.db.selectFrom("users").select(["username", day(sql`created_at`).as("joined")])
            .where("id", "=", userId).executeTakeFirst();
        if (!user) return null;

        const [games, hourRows, playedDays, dailies, bets, topics, levels, duels] = await Promise.all([
            this.games(userId), this.hours(userId), this.days(userId), this.dailies(userId), this.bets(userId),
            this.topics(userId), this.levels(userId), this.duels(userId),
        ]);

        const count = games.reduce((n, g) => n + g.count, 0);
        const hours = Array.from({length: 24}, (_, h) => hourRows.find(r => r.hour === h)?.n ?? 0);
        const answers = topics.reduce((n, t) => n + t.answers, 0);
        const correct = topics.reduce((n, t) => n + t.correct, 0);
        const bestTopic = topics.filter(t => t.answers >= RECAP_MIN.topicAnswers)
            .sort((a, b) => b.correct / b.answers - a.correct / a.answers || b.answers - a.answers)[0];
        const wins = dailies.filter(d => d.rank === 1 && d.total > 1).length;

        return {
            year: RECAP_YEAR,
            username: user.username,
            joined: user.joined,
            played: playedDays.length > 0,
            grids: {
                count, durationMs: games.reduce((n, g) => n + g.ms, 0), gamesCount: games.length,
                games: games.slice(0, 5).map(g => ({code: g.code, name: g.name, count: g.count})),
            },
            days: playedDays.length >= RECAP_MIN.days
                ? {played: playedDays, streak: longestStreak(playedDays), hour: favouriteHour(hours)} : null,
            daily: dailies.length >= RECAP_MIN.dailies
                ? {done: dailies.length, podiums: dailies.filter(d => d.rank <= 3 && d.total > 1).length, wins, best: bestDaily(dailies)} : null,
            chance: bets.count >= RECAP_MIN.bets ? bets.best : null,
            quizz: answers >= RECAP_MIN.answers
                ? {answers, percent: Math.round(correct / answers * 100), topic: bestTopic ? await this.topicName(bestTopic.topic) : null} : null,
            duel: await this.bestDuel(userId, duels),
            everyone: {grids: everyone},
            joker: recapJoker({
                hours, grids: count, topGame: games[0]?.count ?? 0, games: games.length, playedDays: playedDays.length,
                possibleDays: possibleDays(user.joined > RECAP_DATA_START ? user.joined : RECAP_DATA_START, playedDays),
                dailies: dailies.length, dailyWins: wins, levels, answers, correct, bets: bets.count, friendChallenges: duels.length,
            }),
        };
    }

    private async games(userId: string) {
        const {rows} = await sql<{ code: string; name: string; count: number; ms: number }>`
            select r.game_code as code, g.designation as name, count(*)::int as count, sum(r.duration_ms)::float8 as ms
            from game_results r join games g on g.code = r.game_code
            where r.user_id = ${userId} and ${inYear(sql`r.finished_at`)}
            group by 1, 2 order by count desc, max(r.finished_at) desc`.execute(this.db);
        return rows;
    }

    private async hours(userId: string) {
        const {rows} = await sql<{ hour: number; n: number }>`
            select extract(hour from finished_at at time zone ${TZ})::int as hour, count(*)::int as n
            from game_results where user_id = ${userId} and ${inYear(sql`finished_at`)} group by 1`.execute(this.db);
        return rows;
    }

    // Jours joués, comme la flamme : grille, quizz fini, mise ou roue du jour
    private async days(userId: string): Promise<string[]> {
        const {rows} = await sql<{ date: string }>`
            select ${day(sql`finished_at`)} as date from game_results where user_id = ${userId} and ${inYear(sql`finished_at`)}
            union select ${day(sql`finished_at`)} from quizz_games where user_id = ${userId} and ${inYear(sql`finished_at`)}
            union select ${day(sql`created_at`)} from casino_plays where user_id = ${userId} and ${inYear(sql`created_at`)}
            union select spin_date::text from daily_wheel_spins
                where user_id = ${userId} and spin_date between ${RECAP_START}::date and ${RECAP_LAST_DAY}::date
            order by 1`.execute(this.db);
        return rows.map(r => r.date);
    }

    // Défis du jour réussis, avec la place finale (ex aequo : même place, comme le classement du jour)
    private async dailies(userId: string) {
        const {rows} = await sql<{ code: string; name: string; date: string; durationMs: number; rank: number; total: number }>`
            select d.game_code as code, g.designation as name, d.challenge_date::text as date, d.duration_ms as "durationMs",
                   p.rank, p.total
            from daily_results d join games g on g.code = d.game_code
            cross join lateral (
                select (count(*) filter (where o.duration_ms < d.duration_ms) + 1)::int as rank, count(*)::int as total
                from daily_results o where o.challenge_date = d.challenge_date and o.game_code = d.game_code) p
            where d.user_id = ${userId} and d.challenge_date between ${RECAP_START}::date and ${RECAP_LAST_DAY}::date`.execute(this.db);
        return rows;
    }

    // Nombre de mises, et plus gros gain net en une partie (null s'il n'a jamais gagné plus que sa mise)
    private async bets(userId: string) {
        const {rows} = await sql<{ game: string; gain: number; date: string; count: number }>`
            select game, (payout - bet)::float8 as gain, ${day(sql`created_at`)} as date, (count(*) over ())::int as count
            from casino_plays where user_id = ${userId} and ${inYear(sql`created_at`)}
            order by payout - bet desc, created_at limit 1`.execute(this.db);
        const best = rows[0];
        return {count: best?.count ?? 0, best: best && best.gain > 0 ? {game: best.game, gain: best.gain, date: best.date} : null};
    }

    private async topics(userId: string) {
        const {rows} = await sql<{ topic: string; answers: number; correct: number }>`
            select topic_id as topic, count(*)::int as answers, (count(*) filter (where correct))::int as correct
            from quizz_answers where user_id = ${userId} and ${inYear(sql`created_at`)} group by 1`.execute(this.db);
        return rows;
    }

    // Niveaux réussis pour la première fois dans l'année (jeux et saison)
    private async levels(userId: string): Promise<number> {
        const {rows} = await sql<{ n: number }>`
            select ((select count(*) from puzzle_level_progress where user_id = ${userId} and ${inYear(sql`completed_at`)})
                  + (select count(*) from season_level_progress where user_id = ${userId} and ${inYear(sql`completed_at`)}))::int as n`.execute(this.db);
        return rows[0]?.n ?? 0;
    }

    /*
     * Défis entre deux joueurs que les deux ont finis dans l'année (c'est le dernier à jouer qui donne la date) :
     * grilles envoyées et duels (le temps le plus court gagne), duels du Quizz (le plus de points gagne).
     */
    private async duels(userId: string) {
        const {rows} = await sql<{ opponent: string; result: number }>`
            with grids as (
                select c.sender_id, p.user_id as player_id, coalesce(c.sender_ms, s.duration_ms) as sender_ms, p.duration_ms as player_ms,
                       greatest(p.finished_at, s.finished_at) as finished_at
                from friend_challenges c
                join friend_challenge_players p on p.challenge_id = c.id and p.user_id <> c.sender_id
                left join friend_challenge_players s on s.challenge_id = c.id and s.user_id = c.sender_id
                where (c.sender_id = ${userId} or p.user_id = ${userId}) and p.duration_ms is not null)
            select case when sender_id = ${userId} then player_id else sender_id end as opponent,
                   case when sender_id = ${userId} then sign(player_ms - sender_ms) else sign(sender_ms - player_ms) end::int as result
            from grids where sender_ms is not null and ${inYear(sql`finished_at`)}
            union all
            select case when challenger_id = ${userId} then opponent_id else challenger_id end,
                   case when challenger_id = ${userId} then sign(challenger_score - opponent_score) else sign(opponent_score - challenger_score) end::int
            from quizz_duels where (challenger_id = ${userId} or opponent_id = ${userId}) and opponent_id is not null
                and challenger_score is not null and opponent_score is not null and ${inYear(sql`finished_at`)}`.execute(this.db);
        return rows;
    }

    // L'ami·e le plus défié·e, seulement si l'amitié tient toujours
    private async bestDuel(userId: string, duels: { opponent: string; result: number }[]): Promise<Recap["duel"]> {
        const scores = new Map<string, { wins: number; losses: number; draws: number }>();
        for (const {opponent, result} of duels) {
            const s = scores.get(opponent) ?? {wins: 0, losses: 0, draws: 0};
            if (result > 0) s.wins++;
            else if (result < 0) s.losses++;
            else s.draws++;
            scores.set(opponent, s);
        }
        const played = (s: { wins: number; losses: number; draws: number }) => s.wins + s.losses + s.draws;
        const rivals = [...scores].filter(([, s]) => played(s) >= RECAP_MIN.duels).sort((a, b) => played(b[1]) - played(a[1]));
        if (rivals.length === 0) return null;
        const friends = await this.db.selectFrom("users as u").select(["u.id", "u.username", "u.avatar", "u.user_level as level"])
            .where("u.id", "in", rivals.map(([id]) => id))
            .where(sql<boolean>`exists (select 1 from friendships f where f.status = 'accepted'
                and ((f.requester_id = ${userId} and f.addressee_id = u.id) or (f.addressee_id = ${userId} and f.requester_id = u.id)))`)
            .execute();
        for (const [id, score] of rivals) {
            const friend = friends.find(f => f.id === id);
            if (friend) return {username: friend.username, avatar: friend.avatar, level: friend.level, ...score};
        }
        return null;
    }
}

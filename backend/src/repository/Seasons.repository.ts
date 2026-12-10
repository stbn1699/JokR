import {sql, type Kysely, type RawBuilder} from "kysely";
import type {DB} from "../db/schema.js";
import {dailyDate} from "../utils/dailyDate.js";
import {addXp} from "../utils/leveling.js";
import {
    type Season, SEASON_ITEM_FALLBACK, SEASON_LEVEL_XP, SEASON_MAX_LEVEL, seasonAt, seasonById, seasonLevel, type SeasonReward, seasonReward,
} from "../utils/seasons.js";

// Niveau de saison d'un joueur (saison en cours), renvoyé avec son profil
export type SeasonInfo = { id: string; level: number; xp: number };

// Récompense du passe remise pour un niveau (item null : objet déjà possédé, remplacé par des crédits)
export type GrantedReward = { level: number; credits: number; spins: number; tickets: number; xp: number; item: string | null };

// Loterie où vont les tickets du passe (comptés pour sa période en cours, sans rien ajouter à la cagnotte)
export const SEASON_TICKETS_LOTTERY = "week";

// Ce qu'un gain d'XP a fait au niveau de saison (levelUp : on a changé de niveau ; rewards : récompenses remises)
export type SeasonGain = SeasonInfo & { levelUp: boolean; rewards: GrantedReward[] };

/*
 * Ajoute de l'XP au niveau de saison du joueur, pour la saison en cours (rien entre deux saisons), et remet les
 * récompenses du passe des niveaux atteints. À appeler dans la même transaction que le gain d'XP du compte :
 * toute l'XP gagnée compte pour les deux.
 */
export async function addSeasonXp(db: Kysely<DB>, userId: string, xp: number, today: string = dailyDate()): Promise<SeasonGain | null> {
    const season = seasonAt(today);
    if (!season || xp <= 0) return null;
    const row = await db.insertInto("season_progress")
        .values({user_id: userId, season_id: season.id, xp})
        .onConflict(oc => oc.columns(["user_id", "season_id"]).doUpdateSet(eb => ({xp: eb("season_progress.xp", "+", xp)})))
        .returning("xp")
        .executeTakeFirstOrThrow();
    const level = seasonLevel(row.xp);
    const rewards = await claimSeasonRewards(db, userId, season);
    return {id: season.id, level, xp: row.xp, levelUp: level > seasonLevel(row.xp - xp), rewards};
}

/*
 * Remet les récompenses du passe pas encore données, jusqu'au niveau de saison atteint : crédits, tours de roue
 * en plus, tickets de la loterie de la semaine, XP du compte (pas de la saison : le passe ne se nourrit pas
 * lui-même), objets de la saison (déjà possédé : SEASON_ITEM_FALLBACK crédits à la place). La ligne de saison est
 * verrouillée : deux appels simultanés ne donnent jamais deux fois la même récompense.
 */
export async function claimSeasonRewards(db: Kysely<DB>, userId: string, season: Season): Promise<GrantedReward[]> {
    const run = async (trx: Kysely<DB>) => {
        const row = await trx.selectFrom("season_progress").select(["xp", "rewarded_level"])
            .where("user_id", "=", userId).where("season_id", "=", season.id)
            .forUpdate().executeTakeFirst();
        if (!row) return [];
        const level = seasonLevel(row.xp);
        if (level <= row.rewarded_level) return [];

        const granted: GrantedReward[] = [];
        for (let l = row.rewarded_level + 1; l <= level; l++) {
            const reward: SeasonReward = seasonReward(season, l) ?? {};
            let credits = reward.credits ?? 0;
            let item: string | null = null;
            if (reward.item) {
                const inserted = await trx.insertInto("user_items").values({user_id: userId, item_id: reward.item, price: 0})
                    .onConflict(oc => oc.columns(["user_id", "item_id"]).doNothing())
                    .returning("item_id").executeTakeFirst();
                if (inserted) item = reward.item;
                else credits += SEASON_ITEM_FALLBACK;
            }
            granted.push({level: l, credits, spins: reward.spins ?? 0, tickets: reward.tickets ?? 0, xp: reward.xp ?? 0, item});
        }
        const total = (key: "credits" | "spins" | "tickets" | "xp") => granted.reduce((n, g) => n + g[key], 0);
        const [credits, spins, tickets, xp] = [total("credits"), total("spins"), total("tickets"), total("xp")];
        if (credits > 0 || spins > 0) {
            await trx.updateTable("users")
                .set(eb => ({credits: eb("credits", "+", credits), bonus_spins: eb("bonus_spins", "+", spins)}))
                .where("id", "=", userId).execute();
        }
        if (xp > 0) {
            const user = await trx.selectFrom("users").select(["user_level", "user_xp"]).where("id", "=", userId).forUpdate().executeTakeFirstOrThrow();
            const next = addXp(user.user_level, user.user_xp, xp);
            await trx.updateTable("users").set({user_level: next.level, user_xp: next.xp}).where("id", "=", userId).execute();
        }
        if (tickets > 0) {
            await trx.insertInto("lottery_bonus_tickets")
                .values({user_id: userId, kind: SEASON_TICKETS_LOTTERY, tickets, source: "season"}).execute();
        }
        await trx.updateTable("season_progress").set({rewarded_level: level})
            .where("user_id", "=", userId).where("season_id", "=", season.id).execute();
        return granted;
    };
    // déjà dans une transaction (gain d'XP) : on s'en sert, sinon on en ouvre une
    return db.isTransaction ? run(db) : db.transaction().execute(run);
}

/*
 * Niveau de saison d'un joueur dans une requête qui renvoie des joueurs (icône de profil avec sa pastille) :
 * `userId` est la colonne de l'identifiant du joueur (ex. "users.id", "u.id"). Vaut 1 pour un joueur qui n'a rien
 * gagné cette saison, null entre deux saisons (la pastille montre alors le niveau du compte).
 */
export function seasonLevelOf(userId: string, today: string = dailyDate()): RawBuilder<number | null> {
    const season = seasonAt(today);
    if (!season) return sql<number | null>`null::int`;
    return sql<number | null>`coalesce((select least(${SEASON_MAX_LEVEL}, 1 + sp.xp / ${SEASON_LEVEL_XP})
        from season_progress sp where sp.user_id = ${sql.ref(userId)} and sp.season_id = ${season.id}), 1)`;
}

export class SeasonsRepository {
    constructor(private db: Kysely<DB>) {
    }

    // Niveau de saison du joueur (null entre deux saisons)
    async of(userId: string, today: string = dailyDate()): Promise<SeasonInfo | null> {
        const season = seasonAt(today);
        if (!season) return null;
        const row = await this.db.selectFrom("season_progress").select("xp")
            .where("user_id", "=", userId).where("season_id", "=", season.id)
            .executeTakeFirst();
        const xp = row?.xp ?? 0;
        return {id: season.id, level: seasonLevel(xp), xp};
    }

    /*
     * Page de la saison : niveau, XP, récompenses déjà remises, tours de roue en plus. Remet d'abord les
     * récompenses en attente (niveaux atteints avant le passe, XP reprise depuis le début de la saison).
     */
    async page(userId: string, seasonId: string): Promise<{
        level: number; xp: number; rewardedLevel: number; bonusSpins: number; credits: number; rewards: GrantedReward[];
    }> {
        const season = seasonById(seasonId);
        const rewards = season ? await claimSeasonRewards(this.db, userId, season) : [];
        const [row, user] = await Promise.all([
            this.db.selectFrom("season_progress").select(["xp", "rewarded_level"])
                .where("user_id", "=", userId).where("season_id", "=", seasonId).executeTakeFirst(),
            this.db.selectFrom("users").select(["bonus_spins", "credits"]).where("id", "=", userId).executeTakeFirst(),
        ]);
        const xp = row?.xp ?? 0;
        return {level: seasonLevel(xp), xp, rewardedLevel: row?.rewarded_level ?? 1, bonusSpins: user?.bonus_spins ?? 0, credits: user?.credits ?? 0, rewards};
    }
}

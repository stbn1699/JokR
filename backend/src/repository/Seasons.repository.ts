import {sql, type Kysely, type RawBuilder} from "kysely";
import type {DB} from "../db/schema.js";
import {dailyDate} from "../utils/dailyDate.js";
import {SEASON_LEVEL_XP, SEASON_MAX_LEVEL, seasonAt, seasonLevel} from "../utils/seasons.js";

// Niveau de saison d'un joueur (saison en cours), renvoyé avec son profil
export type SeasonInfo = { id: string; level: number; xp: number };

// Ce qu'un gain d'XP a fait au niveau de saison (levelUp : on a changé de niveau)
export type SeasonGain = SeasonInfo & { levelUp: boolean };

/*
 * Ajoute de l'XP au niveau de saison du joueur, pour la saison en cours (rien entre deux saisons).
 * À appeler dans la même transaction que le gain d'XP du compte : toute l'XP gagnée compte pour les deux.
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
    return {id: season.id, level, xp: row.xp, levelUp: level > seasonLevel(row.xp - xp)};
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
}

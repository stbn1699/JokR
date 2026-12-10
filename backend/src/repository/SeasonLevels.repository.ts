import {sql, type Kysely} from "kysely";
import type {DB} from "../db/schema.js";

/*
 * Progression des niveaux de saison (voir utils/seasonLevels.ts) : un enregistrement par niveau réussi, avec le
 * meilleur temps.
 */
export class SeasonLevelsRepository {
    constructor(private db: Kysely<DB>) {
    }

    // Niveaux de saison réussis par le joueur, avec son meilleur temps
    async progress(userId: string, seasonId: string): Promise<{ slot: number; bestMs: number }[]> {
        const rows = await this.db.selectFrom("season_level_progress").select(["slot", "best_ms"])
            .where("user_id", "=", userId).where("season_id", "=", seasonId).orderBy("slot").execute();
        return rows.map(r => ({slot: r.slot, bestMs: r.best_ms}));
    }

    // Niveau réussi : enregistré, ou meilleur temps mis à jour ; `first` : première réussite
    async complete(userId: string, seasonId: string, slot: number, durationMs: number): Promise<{ first: boolean }> {
        const row = await this.db.insertInto("season_level_progress")
            .values({user_id: userId, season_id: seasonId, slot, best_ms: durationMs})
            .onConflict(oc => oc.columns(["user_id", "season_id", "slot"]).doUpdateSet({
                best_ms: sql`least(season_level_progress.best_ms, excluded.best_ms)`,
            }))
            // xmax = 0 : la ligne vient d'être créée (pas mise à jour)
            .returning(sql<boolean>`(xmax = 0)`.as("inserted"))
            .executeTakeFirstOrThrow();
        return {first: row.inserted};
    }
}

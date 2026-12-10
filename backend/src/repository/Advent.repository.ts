import type {Kysely} from "kysely";
import type {DB} from "../db/schema.js";
import {addXp} from "../utils/leveling.js";
import {addSeasonXp} from "./Seasons.repository.js";
import {ADVENT_ITEM_FALLBACK, type AdventReward} from "../utils/advent.js";

// Ce qu'une case ouverte a donné
export type AdventGift = { credits: number; xp: number; item: string | null };

export type AdventOpening = AdventGift & { day: number };

export type AdventOpenResult =
    | { ok: true; gift: AdventGift; credits: number; level: number; xp: number }
    | { ok: false; reason: "opened" | "user" };

/*
 * Calendrier de l'avent (voir utils/advent.ts) : cases ouvertes dans advent_openings, une fois par joueur et par année.
 * Les objets de Noël vont dans user_items (prix 0), comme les cadeaux de la roue du jour.
 */
export class AdventRepository {
    constructor(private db: Kysely<DB>) {
    }

    // Cases ouvertes par le joueur cette année-là, dans l'ordre des jours
    async openings(userId: string, year: number): Promise<AdventOpening[]> {
        const rows = await this.db.selectFrom("advent_openings").select(["day", "credits", "xp", "item_id"])
            .where("user_id", "=", userId).where("year", "=", year).orderBy("day").execute();
        return rows.map(r => ({day: r.day, credits: r.credits, xp: r.xp, item: r.item_id}));
    }

    /**
     * Ouvre une case et donne son contenu, dans une transaction (ligne du joueur verrouillée : deux ouvertures
     * simultanées passent l'une après l'autre). Objet déjà possédé : ADVENT_ITEM_FALLBACK crédits à la place.
     * Case déjà ouverte cette année : rien n'est donné.
     */
    async open(userId: string, year: number, day: number, reward: AdventReward): Promise<AdventOpenResult> {
        return this.db.transaction().execute(async trx => {
            const user = await trx.selectFrom("users").select(["credits", "user_level", "user_xp"])
                .where("id", "=", userId).forUpdate().executeTakeFirst();
            if (!user) return {ok: false, reason: "user"} as const;

            const opened = await trx.selectFrom("advent_openings").select("day")
                .where("user_id", "=", userId).where("year", "=", year).where("day", "=", day).executeTakeFirst();
            if (opened) return {ok: false, reason: "opened"} as const;

            let credits = reward.credits ?? 0;
            const xp = reward.xp ?? 0;
            let item: string | null = null;
            if (reward.item) {
                const owned = await trx.selectFrom("user_items").select("item_id")
                    .where("user_id", "=", userId).where("item_id", "=", reward.item).executeTakeFirst();
                if (owned) {
                    credits += ADVENT_ITEM_FALLBACK;
                } else {
                    item = reward.item;
                    await trx.insertInto("user_items").values({user_id: userId, item_id: item, price: 0}).execute();
                }
            }

            await trx.insertInto("advent_openings").values({user_id: userId, year, day, credits, xp, item_id: item}).execute();

            const next = addXp(user.user_level, user.user_xp, xp);
            const updated = await trx.updateTable("users")
                .set(eb => ({credits: eb("credits", "+", credits), user_level: next.level, user_xp: next.xp}))
                .where("id", "=", userId).returning("credits").executeTakeFirstOrThrow();
            await addSeasonXp(trx, userId, xp);
            return {ok: true, gift: {credits, xp, item}, credits: updated.credits, level: next.level, xp: next.xp} as const;
        });
    }

    // Referme toutes les cases du joueur cette année-là (administrateurs, pour tester) ; les objets gagnés restent
    async reset(userId: string, year: number): Promise<number> {
        const result = await this.db.deleteFrom("advent_openings")
            .where("user_id", "=", userId).where("year", "=", year).executeTakeFirst();
        return Number(result.numDeletedRows);
    }
}

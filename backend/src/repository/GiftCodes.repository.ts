import {sql, type Kysely} from "kysely";
import type {DB} from "../db/schema.js";
import {addXp} from "../utils/leveling.js";
import {SEASON_TICKETS_LOTTERY} from "./Seasons.repository.js";
import {GIFT_ITEM_FALLBACK, giftCodeRefusal, type GiftRefusal, type GiftRewards, type GiftSettings, type GrantedGift} from "../utils/giftCodes.js";

// Popup d'un code (titre et corps vides : message par défaut)
export type GiftPopup = { id: number; title: string; body: string; format: "markdown" | "html"; css: string };

// Un code dans la console d'administration
export type GiftCodeAdmin = GiftSettings & { id: number; code: string; label: string; uses: number; createdAt: string; updatedAt: string };

export type GiftCodeUse = { userId: string; username: string | null; usedAt: string; rewards: GrantedGift };

export type RedeemResult =
    | { ok: true; label: string; granted: GrantedGift; popup: GiftPopup; credits: number; level: number; xp: number }
    | { ok: false; reason: GiftRefusal };

export type CodeRow = {
    id: number; code: string; label: string; note: string; max_uses: number | null; expires_at: Date | null; active: boolean;
    rewards: GiftRewards; popup_title: string; popup_body: string; popup_format: "markdown" | "html"; popup_css: string;
    created_at: Date; updated_at: Date;
};

export const popupOf = (row: CodeRow): GiftPopup =>
    ({id: row.id, title: row.popup_title, body: row.popup_body, format: row.popup_format, css: row.popup_css});

const settingsColumns = (s: GiftSettings) => ({
    note: s.note, max_uses: s.maxUses, expires_at: s.expiresAt ? new Date(s.expiresAt) : null, active: s.active,
    rewards: JSON.stringify(s.rewards), popup_title: s.popupTitle, popup_body: s.popupBody, popup_format: s.popupFormat,
    popup_css: s.popupCss,
});

const adminOf = (row: CodeRow, uses: number): GiftCodeAdmin => ({
    id: row.id, code: row.code, label: row.label, note: row.note, maxUses: row.max_uses,
    expiresAt: row.expires_at?.toISOString() ?? null, active: row.active, rewards: row.rewards,
    popupTitle: row.popup_title, popupBody: row.popup_body, popupFormat: row.popup_format, popupCss: row.popup_css,
    uses, createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(),
});

// Ce que donneraient des récompenses à quelqu'un qui n'a aucun des objets (mode admin : rien n'est donné)
export const previewGift = (r: GiftRewards): GrantedGift =>
    ({credits: r.credits ?? 0, xp: r.xp ?? 0, spins: r.spins ?? 0, tickets: r.tickets ?? 0, items: r.items ?? []});

/*
 * Codes cadeaux (voir utils/giftCodes.ts) : les codes dans gift_codes, les utilisations dans gift_code_uses
 * (une par compte et par code). Les objets vont dans user_items (prix 0), comme ceux du passe de saison.
 */
export class GiftCodesRepository {
    constructor(private db: Kysely<DB>) {
    }

    // Popup et récompenses d'un code (mode admin : pour voir la popup sans rien donner)
    async find(code: string): Promise<CodeRow | undefined> {
        return await this.db.selectFrom("gift_codes").selectAll().where("code", "=", code).executeTakeFirst() as CodeRow | undefined;
    }

    /**
     * Utilise un code (forme normalisée) pour un joueur, dans une transaction. La ligne du code est verrouillée :
     * deux joueurs qui l'utilisent en même temps passent l'un après l'autre (le nombre maximum est respecté), et la
     * clé primaire de gift_code_uses empêche un même compte de l'utiliser deux fois. Objet déjà possédé :
     * GIFT_ITEM_FALLBACK crédits à la place.
     */
    async redeem(userId: string, code: string, now: Date = new Date()): Promise<RedeemResult> {
        return this.db.transaction().execute(async trx => {
            const row = await trx.selectFrom("gift_codes").selectAll().where("code", "=", code).forUpdate().executeTakeFirst() as CodeRow | undefined;
            if (!row) return {ok: false, reason: "unknown"} as const;
            const [{uses}, used] = await Promise.all([
                trx.selectFrom("gift_code_uses").select(eb => eb.fn.countAll<string>().as("uses"))
                    .where("code_id", "=", row.id).executeTakeFirstOrThrow(),
                trx.selectFrom("gift_code_uses").select("user_id")
                    .where("code_id", "=", row.id).where("user_id", "=", userId).executeTakeFirst(),
            ]);
            const refusal = giftCodeRefusal({active: row.active, expiresAt: row.expires_at, maxUses: row.max_uses}, Number(uses), !!used, now);
            if (refusal) return {ok: false, reason: refusal} as const;

            const user = await trx.selectFrom("users").select(["credits", "user_level", "user_xp"])
                .where("id", "=", userId).forUpdate().executeTakeFirst();
            if (!user) return {ok: false, reason: "unknown"} as const;

            const rewards = row.rewards;
            const granted: GrantedGift = {credits: rewards.credits ?? 0, xp: rewards.xp ?? 0, spins: rewards.spins ?? 0, tickets: rewards.tickets ?? 0, items: []};
            for (const item of rewards.items ?? []) {
                const inserted = await trx.insertInto("user_items").values({user_id: userId, item_id: item, price: 0})
                    .onConflict(oc => oc.columns(["user_id", "item_id"]).doNothing())
                    .returning("item_id").executeTakeFirst();
                if (inserted) granted.items.push(item);
                else granted.credits += GIFT_ITEM_FALLBACK;
            }

            await trx.insertInto("gift_code_uses").values({code_id: row.id, user_id: userId, rewards: JSON.stringify(granted)}).execute();

            const next = addXp(user.user_level, user.user_xp, granted.xp);
            const updated = await trx.updateTable("users")
                .set(eb => ({
                    credits: eb("credits", "+", granted.credits), bonus_spins: eb("bonus_spins", "+", granted.spins),
                    user_level: next.level, user_xp: next.xp,
                }))
                .where("id", "=", userId).returning("credits").executeTakeFirstOrThrow();
            if (granted.tickets > 0) {
                await trx.insertInto("lottery_bonus_tickets")
                    .values({user_id: userId, kind: SEASON_TICKETS_LOTTERY, tickets: granted.tickets, source: "gift_code"}).execute();
            }
            return {ok: true, label: row.label, granted, popup: popupOf(row), credits: updated.credits, level: next.level, xp: next.xp} as const;
        });
    }

    // Tous les codes, les plus récents d'abord, avec leur nombre d'utilisations
    async list(): Promise<GiftCodeAdmin[]> {
        const rows = await this.db.selectFrom("gift_codes as g")
            .selectAll("g")
            .select(eb => eb.selectFrom("gift_code_uses as u").select(eb.fn.countAll<string>().as("n"))
                .whereRef("u.code_id", "=", "g.id").as("uses"))
            .orderBy("g.created_at", "desc").orderBy("g.id", "desc")
            .execute();
        return rows.map(r => adminOf(r as unknown as CodeRow, Number(r.uses ?? 0)));
    }

    // Crée un code (code : forme normalisée) ; null : ce code existe déjà
    async create(code: string, label: string, settings: GiftSettings): Promise<GiftCodeAdmin | null> {
        const row = await this.db.insertInto("gift_codes").values({code, label, ...settingsColumns(settings)})
            .onConflict(oc => oc.column("code").doNothing())
            .returningAll().executeTakeFirst();
        return row ? adminOf(row as CodeRow, 0) : null;
    }

    // Modifie tout sauf le code ; null : code introuvable
    async update(id: number, settings: GiftSettings): Promise<GiftCodeAdmin | null> {
        const row = await this.db.updateTable("gift_codes").set({...settingsColumns(settings), updated_at: sql<Date>`now()`})
            .where("id", "=", id).returningAll().executeTakeFirst();
        if (!row) return null;
        const {uses} = await this.db.selectFrom("gift_code_uses").select(eb => eb.fn.countAll<string>().as("uses"))
            .where("code_id", "=", id).executeTakeFirstOrThrow();
        return adminOf(row as CodeRow, Number(uses));
    }

    // Supprime un code jamais utilisé (un code utilisé se désactive) : "used" s'il a déjà servi
    async remove(id: number): Promise<"ok" | "missing" | "used"> {
        return this.db.transaction().execute(async trx => {
            const row = await trx.selectFrom("gift_codes").select("id").where("id", "=", id).forUpdate().executeTakeFirst();
            if (!row) return "missing" as const;
            const used = await trx.selectFrom("gift_code_uses").select("user_id").where("code_id", "=", id).executeTakeFirst();
            if (used) return "used" as const;
            await trx.deleteFrom("gift_codes").where("id", "=", id).execute();
            return "ok" as const;
        });
    }

    // Qui a utilisé un code, les plus récents d'abord
    async uses(id: number): Promise<GiftCodeUse[]> {
        const rows = await this.db.selectFrom("gift_code_uses as u")
            .leftJoin("users", "users.id", "u.user_id")
            .select(["u.user_id", "users.username", "u.used_at", "u.rewards"])
            .where("u.code_id", "=", id).orderBy("u.used_at", "desc").execute();
        return rows.map(r => ({userId: r.user_id, username: r.username, usedAt: r.used_at.toISOString(), rewards: r.rewards}));
    }
}

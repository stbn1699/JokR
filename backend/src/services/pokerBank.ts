import type {Kysely} from "kysely";
import type {DB} from "../db/schema.js";
import {POKER_ACCOUNT_DAYS, pokerDaysLeft} from "../utils/pokerTable.js";

/*
 * Crédits des parties du multijoueur (table poker_stakes) : caves du poker et mises des autres jeux. Au poker, les règles ne comptent que des jetons
 * (utils/pokerTable.ts) ; ici, on les échange contre les crédits des comptes :
 * - open : la cave de chacun est retirée, tous ou personne (`broke` : ceux qui n'ont pas assez)
 * - save : ce que chacun a, à la fin d'une main ou de la partie, ce qu'on rendrait si le serveur s'arrêtait
 * - pay : un joueur récupère ses jetons ; la ligne disparaît avec, donc on ne paie jamais deux fois
 * - daysLeft : jours à attendre avant qu'un compte récent puisse miser (0 : il peut)
 * - refundAll : au démarrage, les tables coupées par l'arrêt du serveur sont rendues
 */
export type PokerBank = {
    open(table: string, users: string[], cave: number): Promise<{ ok: true } | { ok: false; broke: string[] }>;
    save(table: string, stacks: { userId: string; stack: number }[]): Promise<void>;
    pay(table: string, userId: string, stack: number): Promise<void>;
};

const SETTLE_TRIES = 5;

// Partie finie : chacun touche `stack`, puis sa ligne disparaît. D'abord écrits ensemble : si le serveur s'arrête au
// milieu des paiements, le reste est payé au démarrage. Base en panne : réessayé, puis rendu au prochain démarrage.
export async function settleStakes(bank: PokerBank, table: string, stacks: { userId: string; stack: number }[], tries = SETTLE_TRIES): Promise<void> {
    const retry = async (write: () => Promise<void>) => {
        for (let i = 1; ; i++) {
            try {
                return await write();
            } catch (err) {
                if (i >= tries) throw err;
                await new Promise(r => setTimeout(r, 1000 * i));
            }
        }
    };
    await retry(() => bank.save(table, stacks));
    for (const {userId, stack} of stacks) await retry(() => bank.pay(table, userId, stack));
}

export function createPokerBank(db: Kysely<DB>): PokerBank & { refundAll(): Promise<number>; daysLeft(userId: string): Promise<number> } {
    const pay = (table: string, userId: string, stack: number | null) => db.transaction().execute(async trx => {
        // le compte d'abord, comme partout ailleurs (jamais deux verrous dans l'ordre inverse)
        await trx.selectFrom("users").select("id").where("id", "=", userId).forUpdate().execute();
        const row = await trx.deleteFrom("poker_stakes").where("table_id", "=", table).where("user_id", "=", userId)
            .returning("stack").executeTakeFirst();
        if (!row) return;
        await trx.updateTable("users").set(eb => ({credits: eb("credits", "+", stack ?? row.stack)})).where("id", "=", userId).execute();
    });

    return {
        async open(table, users, cave) {
            return db.transaction().execute(async trx => {
                const rows = await trx.selectFrom("users").select(["id", "credits"]).where("id", "in", users).orderBy("id").forUpdate().execute();
                const broke = users.filter(id => (rows.find(r => r.id === id)?.credits ?? 0) < cave);
                if (broke.length > 0) return {ok: false, broke} as const;
                await trx.updateTable("users").set(eb => ({credits: eb("credits", "-", cave)})).where("id", "in", users).execute();
                await trx.insertInto("poker_stakes").values(users.map(user_id => ({table_id: table, user_id, cave, stack: cave}))).execute();
                return {ok: true} as const;
            });
        },

        async save(table, stacks) {
            await db.transaction().execute(async trx => {
                for (const {userId, stack} of stacks) {
                    await trx.updateTable("poker_stakes").set({stack, updated_at: new Date()})
                        .where("table_id", "=", table).where("user_id", "=", userId).execute();
                }
            });
        },

        pay,

        async daysLeft(userId) {
            const user = await db.selectFrom("users").select("created_at").where("id", "=", userId).executeTakeFirst();
            return user ? pokerDaysLeft(user.created_at, Date.now()) : POKER_ACCOUNT_DAYS;
        },

        async refundAll() {
            const rows = await db.selectFrom("poker_stakes").select(["table_id", "user_id"]).execute();
            for (const r of rows) await pay(r.table_id, r.user_id, null);
            return rows.length;
        },
    };
}

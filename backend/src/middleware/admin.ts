import type {NextFunction, Request, Response} from "express";
import type {Kysely} from "kysely";
import type {DB} from "../db/schema.js";
import type {AuthLocals} from "./auth.js";

/*
 * Refuse la requête si le joueur connecté n'est pas administrateur (users.is_admin).
 * Lu en base à chaque requête : ajouter ou retirer un administrateur prend effet tout de suite.
 * À placer après requireAuth.
 */
export function requireAdmin(db: Kysely<DB>) {
    return async (_req: Request, res: Response<unknown, AuthLocals>, next: NextFunction) => {
        try {
            if (!await isAdmin(db, res.locals.userId!)) {
                res.status(403).json({status: "error", message: "Accès réservé à l'administrateur"});
                return;
            }
            next();
        } catch (err) {
            next(err);
        }
    };
}

// Le joueur est-il administrateur (users.is_admin) ?
export async function isAdmin(db: Kysely<DB>, userId: string): Promise<boolean> {
    const user = await db.selectFrom("users").select("is_admin").where("id", "=", userId).executeTakeFirst();
    return user?.is_admin === true;
}

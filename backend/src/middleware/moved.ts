import {createHmac, timingSafeEqual} from "node:crypto";
import express, {type NextFunction, type Request, type Response} from "express";
import rateLimit from "express-rate-limit";
import {movedPage} from "../utils/movedPage.js";

/*
 * Site déménagé (config.moved, réglé par MOVED_TO dans .env) : l'ancien serveur ne sert plus qu'une page légère
 * « JokR change d'adresse ! » avec un bouton vers la nouvelle adresse. Le site (scripts, API) n'est pas envoyé :
 * pas de téléchargement inutile, et plus personne ne joue sur l'ancienne base.
 *
 * Pour tester sur ce serveur, dans la console du navigateur : jokr.test("MOVED_TEST_KEY") pose un cookie
 * qui rouvre le vrai site sur ce navigateur ; jokr.quitter() le retire.
 */

export const TEST_COOKIE = "jokr_test";
const TEST_COOKIE_DAYS = 30;

// Toujours servis : healthcheck Docker, ads.txt, et ce dont ont besoin la page et le service worker
const ALWAYS_SERVED = new Set([
    "/api/ping",
    "/ads.txt",
    "/sw.js",
    "/offline.html",
    "/favicon.svg",
    "/JokR_Logo_Full_Outline.png",
    "/JosefinSlab.woff2",
]);

// Ajouté au vrai site quand un testeur l'ouvre : un repère « Serveur de test » et jokr.quitter() dans la console
export const TEST_BADGE = `<div style="position:fixed;left:0.5rem;bottom:0.5rem;z-index:2147483647;padding:0.2rem 0.6rem;
border-radius:999px;background:#f43f5e;color:#fff;font:600 0.8rem system-ui,sans-serif;pointer-events:none;opacity:0.85">
Serveur de test</div><script>window.jokr={async quitter(){await fetch("/__moved/quitter",{method:"POST"});
location.reload();return "Accès test retiré";}};</script>`;

export const isAlwaysServed =(path: string): boolean => ALWAYS_SERVED.has(path);

/** Valeur du cookie de test : dépend des deux secrets, donc impossible à fabriquer, et périmée si l'un change. */
export function testCookieValue(jwtSecret: string, testKey: string): string {
    return createHmac("sha256", jwtSecret).update(`moved-test:${testKey}`).digest("base64url");
}

/** Compare sans fuite de temps (longueurs différentes : faux directement). */
export function sameSecret(a: string, b: string): boolean {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
}

export function readCookie(header: string | undefined, name: string): string | undefined {
    for (const part of (header ?? "").split(";")) {
        const [key, ...value] = part.trim().split("=");
        if (key === name) return value.join("=");
    }
    return undefined;
}

export function createMovedHandlers(options: { to: string; testKey: string; jwtSecret: string; apiPrefix: string }) {
    const cookieValue = testCookieValue(options.jwtSecret, options.testKey);
    const isTester = (req: Request) => sameSecret(readCookie(req.headers.cookie, TEST_COOKIE) ?? "", cookieValue);

    // jokr.test("…") / jokr.quitter() : appelés par le script de la page
    const routes = express.Router();
    const tryLimiter = rateLimit({windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false});
    routes.post("/__moved/test", tryLimiter, express.json(), (req, res) => {
        const key = typeof req.body?.key === "string" ? req.body.key : "";
        if (!sameSecret(key, options.testKey)) {
            res.status(403).json({status: "error", message: "Clé incorrecte"});
            return;
        }
        res.cookie(TEST_COOKIE, cookieValue, {
            httpOnly: true, secure: req.secure, sameSite: "lax", path: "/", maxAge: TEST_COOKIE_DAYS * 24 * 3600 * 1000,
        });
        res.json({status: "ok"});
    });
    routes.post("/__moved/quitter", (_req, res) => {
        res.clearCookie(TEST_COOKIE, {path: "/"});
        res.json({status: "ok"});
    });

    /** Laisse passer les testeurs et quelques fichiers ; sinon la page de déménagement (ou une erreur pour l'API). */
    function gate(req: Request, res: Response, next: NextFunction) {
        if (isAlwaysServed(req.path) || isTester(req)) {
            next();
            return;
        }
        res.setHeader("Cache-Control", "no-store");
        if (options.apiPrefix && (req.path === options.apiPrefix || req.path.startsWith(`${options.apiPrefix}/`))) {
            res.status(410).json({status: "error", code: "moved", message: `JokR a déménagé : ${options.to}`, url: options.to});
            return;
        }
        if (req.method !== "GET" && req.method !== "HEAD") {
            res.status(410).end();
            return;
        }
        // Fichiers du site (scripts, images…) : pas envoyés, seule la page compte
        if (req.path.startsWith("/assets/") || /\.[a-z0-9]{2,5}$/i.test(req.path)) {
            res.status(404).end();
            return;
        }
        res.status(200).type("html").send(movedPage(options.to, req.originalUrl));
    }

    return {routes, gate, isTester};
}

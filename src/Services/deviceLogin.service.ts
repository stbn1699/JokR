import {api} from "../api/api.ts";
import type {LoggedUser} from "../Models/loggedUser.model.ts";

/*
 * Connexion par code (voir backend/src/services/deviceLogin.ts) : quand JokR est ouvert dans un lanceur ou une
 * page qui l'intègre (itch.io, son appli…), Google et Discord refusent de s'y ouvrir. Le jeu affiche alors un
 * code, le joueur le valide sur jokr…/lier dans son vrai navigateur, et le jeu récupère sa session.
 */

export const LINK_PATH = "/lier";

export type DeviceStart = { deviceCode: string; userCode: string; expiresIn: number; interval: number };
export type DevicePoll = { status: "pending" | "expired" } | ({ status: "logged_in" } & LoggedUser);

const json = {"Content-Type": "application/json"};

// JokR affiché dans le cadre d'une autre page : page itch.io, appli itch.io, ou tout lanceur qui ouvre le zip
// (itch/index.html). Pas ?source=itch : le lien « Ouvrir dans un onglet » le garde, et là Google marche.
export function isEmbedded(): boolean {
    try {
        return window.self !== window.top;
    } catch {
        // accès à window.top refusé : on est forcément dans le cadre d'un autre site
        return true;
    }
}

// Adresse à ouvrir dans le navigateur, avec le code déjà rempli
export const linkUrl = (userCode: string) => `${window.location.origin}${LINK_PATH}?code=${encodeURIComponent(userCode)}`;

export const deviceLoginService = {
    start(): Promise<DeviceStart> {
        return api<DeviceStart>("/users/device/start", {method: "POST"});
    },

    poll(deviceCode: string, signal?: AbortSignal): Promise<DevicePoll> {
        return api<DevicePoll>("/users/device/poll", {method: "POST", headers: json, body: JSON.stringify({deviceCode})}, signal);
    },

    // Dans le navigateur, joueur connecté : valide le code affiché dans le jeu
    async approve(userCode: string): Promise<void> {
        await api("/users/device/approve", {method: "POST", headers: json, body: JSON.stringify({userCode})});
    },
};

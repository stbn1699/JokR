import {api} from "../api/api.ts";
import type {GiftSettings, GrantedGift} from "../../backend/src/utils/giftCodes.ts";

/*
 * Codes cadeaux et codes promo (voir backend/src/utils/giftCodes.ts et backend/src/routes/GiftCodes.routes.ts).
 */

// Popup d'un code (titre et corps vides : message par défaut)
export interface GiftPopupContent {
    id: number;
    title: string;
    body: string;
    format: "markdown" | "html";
    css: string;
}

export interface GiftRedeemed {
    label: string;
    granted: GrantedGift;
    popup: GiftPopupContent;
    // solde, niveau et XP après (null en mode admin : rien n'est donné)
    credits: number | null;
    level: number | null;
    xp: number | null;
}

// Un code dans la console d'administration
export type GiftCodeAdmin = GiftSettings & { id: number; code: string; label: string; uses: number; createdAt: string; updatedAt: string };

export interface GiftCodeUse {
    userId: string;
    username: string | null;
    usedAt: string;
    rewards: GrantedGift;
}

const json = {"Content-Type": "application/json"};

export const giftCodeService = {
    redeem(code: string): Promise<GiftRedeemed> {
        return api<GiftRedeemed>("/gift-codes/redeem", {method: "POST", headers: json, body: JSON.stringify({code})});
    },

    // Administrateur
    async list(signal?: AbortSignal): Promise<GiftCodeAdmin[]> {
        const {codes} = await api<{ codes: GiftCodeAdmin[] }>("/gift-codes", {method: "GET"}, signal);
        return codes;
    },

    async items(signal?: AbortSignal): Promise<string[]> {
        const {items} = await api<{ items: string[] }>("/gift-codes/items", {method: "GET"}, signal);
        return items;
    },

    // code : choisi à la main ; absent : tiré au hasard
    create(settings: GiftSettings, code: string | null): Promise<GiftCodeAdmin> {
        return api<GiftCodeAdmin>("/gift-codes", {method: "POST", headers: json, body: JSON.stringify({...settings, ...code ? {code} : {random: true}})});
    },

    update(id: number, settings: GiftSettings): Promise<GiftCodeAdmin> {
        return api<GiftCodeAdmin>(`/gift-codes/${id}`, {method: "PUT", headers: json, body: JSON.stringify(settings)});
    },

    async remove(id: number): Promise<void> {
        await api(`/gift-codes/${id}`, {method: "DELETE"});
    },

    async uses(id: number, signal?: AbortSignal): Promise<GiftCodeUse[]> {
        const {uses} = await api<{ uses: GiftCodeUse[] }>(`/gift-codes/${id}/uses`, {method: "GET"}, signal);
        return uses;
    },
};

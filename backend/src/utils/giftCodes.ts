/*
 * Codes cadeaux et codes promo : l'administrateur crée un code dans la console (/admin/codes), choisi à la main
 * (« AMIXEM25 ») ou tiré au hasard (« A1B2-C3D4 ») ; un joueur connecté le tape dans le menu de son compte
 * (« Code cadeau ») et reçoit ses récompenses, avec une popup personnalisée (titre, corps en Markdown ou en HTML,
 * CSS limité à la popup).
 * - Le code ne change plus une fois créé ; tout le reste se modifie (nombre d'utilisateurs, date limite,
 *   récompenses, actif ou non, popup).
 * - On compare les codes sans tenir compte de la casse, des accents, ni des espaces, tirets, points ou soulignés.
 * - Un compte n'utilise un code qu'une fois.
 *
 * Commun au serveur et au site (sans rien qui lise le disque : les objets se vérifient avec une fonction donnée
 * par l'appelant, voir validateGiftSettings).
 */

// Ce que donne un code : crédits, XP du compte, tours de roue en plus, tickets de la loterie de la semaine, objets
export type GiftRewards = { credits?: number; xp?: number; spins?: number; tickets?: number; items?: string[] };

// Ce qu'une utilisation a vraiment donné (objets déjà possédés : remplacés par des crédits, comptés dans credits)
export type GrantedGift = { credits: number; xp: number; spins: number; tickets: number; items: string[] };

export type GiftPopupFormat = "markdown" | "html";

// Paramètres modifiables après la création
export type GiftSettings = {
    note: string;
    maxUses: number | null;
    // ISO 8601 ; null : sans date limite
    expiresAt: string | null;
    active: boolean;
    rewards: GiftRewards;
    popupTitle: string;
    popupBody: string;
    popupFormat: GiftPopupFormat;
    popupCss: string;
};

// Pourquoi un code est refusé
export type GiftRefusal = "unknown" | "inactive" | "expired" | "exhausted" | "used";

export const GIFT_REFUSAL_MESSAGES: Record<GiftRefusal, string> = {
    unknown: "Ce code n'existe pas. Vérifie l'orthographe !",
    inactive: "Ce code n'est plus valable.",
    expired: "Ce code a expiré.",
    exhausted: "Ce code a déjà été utilisé par le nombre maximum de joueurs.",
    used: "Tu as déjà utilisé ce code.",
};

// Code choisi à la main : 3 à 24 lettres et chiffres (une fois normalisé)
export const GIFT_CODE_MIN = 3;
export const GIFT_CODE_MAX = 24;
// Limites des champs (mêmes que la base)
export const GIFT_NOTE_MAX = 200;
export const GIFT_TITLE_MAX = 120;
export const GIFT_BODY_MAX = 20_000;
export const GIFT_CSS_MAX = 20_000;
export const GIFT_ITEMS_MAX = 20;
// Garde-fous des récompenses (une faute de frappe ne donne pas un milliard de crédits)
export const GIFT_REWARD_MAX = {credits: 100_000, xp: 100_000, spins: 100, tickets: 100} as const;

// Crédits donnés à la place d'un objet déjà possédé
export const GIFT_ITEM_FALLBACK = 150;

// Codes tirés au hasard : sans 0/O, 1/I/L, U/V, rien qui se confonde à la lecture
export const GIFT_ALPHABET = "ABCDEFGHJKMNPQRSTWXYZ23456789";

/*
 * Forme normalisée d'un code, celle qu'on compare et qu'on enregistre : majuscules, sans accents, sans espaces,
 * tirets, points ni soulignés. null : il reste autre chose que des lettres et des chiffres, ou la longueur ne va pas.
 */
export function normalizeGiftCode(input: unknown): string | null {
    if (typeof input !== "string") return null;
    const raw = input.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[\s\-_.]/g, "");
    if (raw.length < GIFT_CODE_MIN || raw.length > GIFT_CODE_MAX || !/^[A-Z0-9]+$/.test(raw)) return null;
    return raw;
}

// Entier au hasard dans [0, n) (crypto du navigateur ou de Node)
const cryptoInt = (n: number): number => {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0]! % n;
};

// Code au hasard, au format « A1B2-C3D4 » (8 caractères en deux groupes)
export function generateGiftCode(randomInt: (n: number) => number = cryptoInt): string {
    const chars = Array.from({length: 8}, () => GIFT_ALPHABET[randomInt(GIFT_ALPHABET.length)]);
    return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

// Le code est-il encore utilisable par ce joueur ? null : oui
export function giftCodeRefusal(code: { active: boolean; expiresAt: Date | null; maxUses: number | null } | undefined,
                                uses: number, alreadyUsed: boolean, now: Date = new Date()): GiftRefusal | null {
    if (!code) return "unknown";
    if (alreadyUsed) return "used";
    if (!code.active) return "inactive";
    if (code.expiresAt && code.expiresAt.getTime() <= now.getTime()) return "expired";
    if (code.maxUses !== null && uses >= code.maxUses) return "exhausted";
    return null;
}

// Les récompenses sont-elles vides ?
export const giftIsEmpty = (r: GiftRewards): boolean =>
    !r.credits && !r.xp && !r.spins && !r.tickets && !(r.items?.length);

type Check<T> = { ok: true; value: T } | { ok: false; error: string };

// Entier positif ou nul, borné ; absent / 0 : rien
function amount(raw: unknown, max: number, label: string): Check<number | undefined> {
    if (raw === undefined || raw === null || raw === "" || raw === 0) return {ok: true, value: undefined};
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 0) return {ok: false, error: `${label} : un nombre entier positif`};
    if (raw > max) return {ok: false, error: `${label} : ${max.toLocaleString("fr-FR")} au plus`};
    return {ok: true, value: raw};
}

// Récompenses envoyées par la console ; isItem : l'identifiant est-il un objet qu'on peut donner ?
export function validateGiftRewards(raw: unknown, isItem: (id: string) => boolean): Check<GiftRewards> {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {ok: false, error: "Récompenses invalides"};
    const r = raw as Record<string, unknown>;
    const rewards: GiftRewards = {};
    const labels = {credits: "Crédits", xp: "XP", spins: "Tours de roue", tickets: "Tickets de loterie"} as const;
    for (const key of ["credits", "xp", "spins", "tickets"] as const) {
        const check = amount(r[key], GIFT_REWARD_MAX[key], labels[key]);
        if (!check.ok) return check;
        if (check.value) rewards[key] = check.value;
    }
    if (r.items !== undefined) {
        if (!Array.isArray(r.items) || r.items.some(i => typeof i !== "string")) return {ok: false, error: "Objets invalides"};
        const items = [...new Set((r.items as string[]).map(i => i.trim()).filter(Boolean))];
        if (items.length > GIFT_ITEMS_MAX) return {ok: false, error: `${GIFT_ITEMS_MAX} objets au plus`};
        const unknown = items.find(i => !isItem(i));
        if (unknown) return {ok: false, error: `Objet inconnu : ${unknown}`};
        if (items.length) rewards.items = items;
    }
    return {ok: true, value: rewards};
}

const text = (raw: unknown, max: number, label: string): Check<string> => {
    if (raw === undefined || raw === null) return {ok: true, value: ""};
    if (typeof raw !== "string") return {ok: false, error: `${label} invalide`};
    if (raw.length > max) return {ok: false, error: `${label} : ${max.toLocaleString("fr-FR")} caractères au plus`};
    return {ok: true, value: raw};
};

// Paramètres envoyés par la console (création ou modification) : tout est vérifié et ramené à sa forme enregistrée
export function validateGiftSettings(raw: unknown, isItem: (id: string) => boolean): Check<GiftSettings> {
    if (typeof raw !== "object" || raw === null) return {ok: false, error: "Paramètres invalides"};
    const r = raw as Record<string, unknown>;

    const note = text(r.note, GIFT_NOTE_MAX, "Note");
    if (!note.ok) return note;
    const title = text(r.popupTitle, GIFT_TITLE_MAX, "Titre");
    if (!title.ok) return title;
    const body = text(r.popupBody, GIFT_BODY_MAX, "Message");
    if (!body.ok) return body;
    const css = text(r.popupCss, GIFT_CSS_MAX, "CSS");
    if (!css.ok) return css;

    let maxUses: number | null = null;
    if (r.maxUses !== undefined && r.maxUses !== null && r.maxUses !== "") {
        if (typeof r.maxUses !== "number" || !Number.isInteger(r.maxUses) || r.maxUses < 1) {
            return {ok: false, error: "Nombre d'utilisateurs : un entier, 1 au moins (vide : illimité)"};
        }
        maxUses = r.maxUses;
    }

    let expiresAt: string | null = null;
    if (r.expiresAt !== undefined && r.expiresAt !== null && r.expiresAt !== "") {
        const date = typeof r.expiresAt === "string" ? new Date(r.expiresAt) : null;
        if (!date || Number.isNaN(date.getTime())) return {ok: false, error: "Date limite invalide"};
        expiresAt = date.toISOString();
    }

    const format = r.popupFormat ?? "markdown";
    if (format !== "markdown" && format !== "html") return {ok: false, error: "Format du message : markdown ou html"};

    const rewards = validateGiftRewards(r.rewards ?? {}, isItem);
    if (!rewards.ok) return rewards;

    return {
        ok: true, value: {
            note: note.value.trim(), maxUses, expiresAt, active: r.active === undefined ? true : r.active === true,
            rewards: rewards.value, popupTitle: title.value.trim(), popupBody: body.value, popupFormat: format, popupCss: css.value,
        },
    };
}

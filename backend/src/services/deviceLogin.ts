import {randomBytes, randomInt} from "node:crypto";

/*
 * Connexion par code, pour JokR ouvert dans un lanceur ou une page qui l'intègre (itch.io, son appli…) :
 * Google et Discord refusent de s'y ouvrir. Même principe que la connexion d'une TV :
 * 1. le jeu demande un code (start) : il reçoit un code court à afficher (userCode, ex. "KTRB-7QXM")
 *    et un secret qu'il garde pour lui (deviceCode) ;
 * 2. le joueur ouvre jokr…/lier dans son vrai navigateur, se connecte comme d'habitude (Google, Discord ou
 *    mot de passe) et valide le code (approve) ;
 * 3. le jeu, qui redemande régulièrement avec son secret (poll), reçoit alors la session du joueur.
 * Les codes vivent 10 minutes, en mémoire (un redémarrage du serveur les oublie : il suffit d'en redemander un),
 * et ne servent qu'une fois.
 */

export const DEVICE_CODE_TTL_MS = 10 * 60 * 1000;
// Le jeu redemande toutes les 3 secondes
export const DEVICE_POLL_INTERVAL_S = 3;
// Garde-fou mémoire : au-delà, plus de nouveau code jusqu'à ce que les anciens expirent
const MAX_PENDING = 5000;
// Sans 0/O, 1/I/L, U/V : rien qui se confonde à la lecture
const ALPHABET = "ABCDEFGHJKMNPQRSTWXYZ23456789";

type Pending = { userCode: string; expiresAt: number; userId: string | null };

export type PollResult = { status: "pending" } | { status: "expired" } | { status: "approved"; userId: string };

// Code affiché au joueur : 8 caractères en deux groupes
function newUserCode(): string {
    const chars = Array.from({length: 8}, () => ALPHABET[randomInt(ALPHABET.length)]);
    return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

// Le joueur peut taper le code en minuscules, sans tiret ou avec des espaces
export function normalizeUserCode(input: string): string | null {
    const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (raw.length !== 8 || [...raw].some(c => !ALPHABET.includes(c))) return null;
    return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export class DeviceLoginStore {
    // deviceCode → demande en cours
    private pending = new Map<string, Pending>();
    // userCode → deviceCode
    private byUserCode = new Map<string, string>();

    constructor(private readonly now: () => number = Date.now) {}

    start(): { deviceCode: string; userCode: string; expiresIn: number; interval: number } | null {
        this.sweep();
        if (this.pending.size >= MAX_PENDING) return null;
        let userCode = newUserCode();
        while (this.byUserCode.has(userCode)) userCode = newUserCode();
        const deviceCode = randomBytes(32).toString("base64url");
        this.pending.set(deviceCode, {userCode, expiresAt: this.now() + DEVICE_CODE_TTL_MS, userId: null});
        this.byUserCode.set(userCode, deviceCode);
        return {deviceCode, userCode, expiresIn: DEVICE_CODE_TTL_MS / 1000, interval: DEVICE_POLL_INTERVAL_S};
    }

    // Le joueur connecté dans son navigateur valide le code : false si le code est inconnu, expiré ou déjà validé
    approve(userCodeInput: string, userId: string): boolean {
        const userCode = normalizeUserCode(userCodeInput);
        const deviceCode = userCode ? this.byUserCode.get(userCode) : undefined;
        const entry = deviceCode ? this.pending.get(deviceCode) : undefined;
        if (!deviceCode || !entry || entry.userId !== null) return false;
        if (entry.expiresAt <= this.now()) {
            this.remove(deviceCode, entry);
            return false;
        }
        entry.userId = userId;
        return true;
    }

    // Le jeu redemande avec son secret ; une fois validé, la demande est consommée (une seule session)
    poll(deviceCode: string): PollResult {
        const entry = this.pending.get(deviceCode);
        if (!entry) return {status: "expired"};
        if (entry.userId !== null) {
            this.remove(deviceCode, entry);
            return {status: "approved", userId: entry.userId};
        }
        if (entry.expiresAt <= this.now()) {
            this.remove(deviceCode, entry);
            return {status: "expired"};
        }
        return {status: "pending"};
    }

    private remove(deviceCode: string, entry: Pending): void {
        this.pending.delete(deviceCode);
        this.byUserCode.delete(entry.userCode);
    }

    // Oublie les demandes expirées
    private sweep(): void {
        const now = this.now();
        for (const [deviceCode, entry] of this.pending) {
            if (entry.expiresAt <= now) this.remove(deviceCode, entry);
        }
    }
}

export const deviceLogins = new DeviceLoginStore();

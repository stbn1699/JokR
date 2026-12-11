import {describe, expect, it} from "vitest";
import {DEVICE_CODE_TTL_MS, DeviceLoginStore, normalizeUserCode} from "./deviceLogin.js";

function store() {
    let now = 1_000_000;
    const s = new DeviceLoginStore(() => now);
    return {s, advance: (ms: number) => { now += ms; }};
}

describe("connexion par code", () => {
    it("donne un code court lisible et un secret long", () => {
        const {s} = store();
        const started = s.start()!;
        expect(started.userCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
        expect(started.deviceCode.length).toBeGreaterThanOrEqual(40);
        expect(started.expiresIn).toBe(DEVICE_CODE_TTL_MS / 1000);
    });

    it("attend la validation, puis donne le joueur une seule fois", () => {
        const {s} = store();
        const {deviceCode, userCode} = s.start()!;
        expect(s.poll(deviceCode)).toEqual({status: "pending"});
        expect(s.approve(userCode.toLowerCase().replace("-", " "), "user-1")).toBe(true);
        expect(s.poll(deviceCode)).toEqual({status: "approved", userId: "user-1"});
        expect(s.poll(deviceCode)).toEqual({status: "expired"});
    });

    it("refuse un code inconnu, déjà validé ou expiré", () => {
        const {s, advance} = store();
        const a = s.start()!;
        expect(s.approve("ABCD-EFGH", "user-1")).toBe(false);
        expect(s.approve(a.userCode, "user-1")).toBe(true);
        expect(s.approve(a.userCode, "user-2")).toBe(false);

        const b = s.start()!;
        advance(DEVICE_CODE_TTL_MS + 1);
        expect(s.approve(b.userCode, "user-1")).toBe(false);
        expect(s.poll(b.deviceCode)).toEqual({status: "expired"});
    });

    it("ne reconnaît que des codes bien formés", () => {
        expect(normalizeUserCode("ktrb 7qxm")).toBe("KTRB-7QXM");
        expect(normalizeUserCode("KTRB-7QX")).toBeNull();
        // 0, O, 1, I et L ne font pas partie des codes
        expect(normalizeUserCode("K0RB-7QXM")).toBeNull();
        expect(normalizeUserCode("KIRB-7QXM")).toBeNull();
    });
});

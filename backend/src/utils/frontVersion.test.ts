import {describe, expect, it} from "vitest";
import {checkFrontVersion, readFrontVersion} from "./frontVersion.js";

describe("readFrontVersion", () => {
    it("lit la version écrite au build", () => {
        expect(readFrontVersion('<head><meta name="jokr-app" content="7.0.2" /></head>')).toBe("7.0.2");
    });

    it("ne trouve rien dans un site compilé avant la 7.0.2", () => {
        expect(readFrontVersion('<meta name="jokr-app" content="1" />')).toBeNull();
    });
});

describe("checkFrontVersion", () => {
    it("laisse tranquille un onglet à jour, ou quand la version servie est inconnue", () => {
        expect(checkFrontVersion("7.0.2", "7.0.2", false)).toBe("ok");
        expect(checkFrontVersion("7.0.2", null, false)).toBe("ok");
        expect(checkFrontVersion(undefined, null, false)).toBe("ok");
    });

    it("recharge une version différente, même plus récente (retour à la version précédente)", () => {
        expect(checkFrontVersion("7.0.2", "7.1.0", false)).toBe("reload");
        expect(checkFrontVersion("7.1.0", "7.0.2", false)).toBe("reload");
    });

    it("fait croire à une coupure aux sites d'avant la 7.0.2, jusqu'à l'écran de mise à jour", () => {
        expect(checkFrontVersion(undefined, "7.0.2", false)).toBe("unavailable");
        expect(checkFrontVersion(undefined, "7.0.2", true)).toBe("ok");
    });
});

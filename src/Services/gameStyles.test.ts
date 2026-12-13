import {describe, expect, it} from "vitest";
import {GAME_STYLES, type StyleKind} from "../../backend/src/utils/gameStyles.ts";
import {isSeasonItem, SEASON_ITEMS} from "../../backend/src/utils/seasons.ts";
import {DICE_SKINS, diceSkin} from "./diceSkins.ts";
import {YAMS_FELTS, yamsFelt} from "./yamsFelts.ts";
import {POOL_BALLS, POOL_CUES, POOL_TABLES, poolBalls, poolCue, poolTable} from "./poolStyles.ts";

// chaque catalogue du site : le classique (offert) d'abord, puis les styles vendus par le serveur, dans le même ordre
// (les styles des passes de saison à part : ils se gagnent)
const CATALOGS: Record<StyleKind, { id: string; slug: string; free: boolean; season?: boolean }[]> = {
    "dice-skin": DICE_SKINS, "yams-felt": YAMS_FELTS, "pool-table": POOL_TABLES, "pool-balls": POOL_BALLS, "pool-cue": POOL_CUES,
};

describe("styles des jeux", () => {
    it("ont les mêmes identifiants sur le site et le serveur", () => {
        for (const [kind, list] of Object.entries(CATALOGS) as [StyleKind, typeof CATALOGS[StyleKind]][]) {
            const {prefix, slugs} = GAME_STYLES[kind];
            expect(list[0]).toMatchObject({slug: "classique", free: true});
            expect(list.filter(s => !s.free && !s.season).map(s => s.slug)).toEqual([...slugs]);
            for (const s of list.filter(s => s.season)) expect(isSeasonItem(s.id) && SEASON_ITEMS[s.id].kind).toBe(kind);
            for (const s of list) expect(s.id).toBe(`${prefix}-${s.slug}`);
        }
    });

    it("retombent sur le classique pour un identifiant inconnu", () => {
        expect(diceSkin("dice-jade").name).toBe("Jade");
        expect(diceSkin(null)).toBe(DICE_SKINS[0]);
        expect(yamsFelt("yams-tapis-inconnu")).toBe(YAMS_FELTS[0]);
        expect(poolTable(undefined)).toBe(POOL_TABLES[0]);
        expect(poolBalls("billard-billes-neon").slug).toBe("neon");
        expect(poolCue("dice-or")).toBe(POOL_CUES[0]);
    });

    it("donnent une rouge, une jaune et une noire à chaque jeu de billes", () => {
        for (const set of POOL_BALLS) expect([set.red, set.yellow, set.black].every(c => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
    });
});

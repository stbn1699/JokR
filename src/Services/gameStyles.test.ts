import {describe, expect, it} from "vitest";
import {GAME_STYLES, type StyleKind} from "../../backend/src/utils/gameStyles.ts";
import {isSeasonItem, SEASON_ITEMS} from "../../backend/src/utils/seasons.ts";
import {DICE_SKINS, diceSkin} from "./diceSkins.ts";
import {DISC_STYLES, discMaterial} from "./discStyles.ts";
import {MARK_STYLES, markMaterial} from "./markStyles.ts";

// chaque catalogue du site : le classique (offert) d'abord, puis les styles vendus par le serveur, dans le même ordre
// (les styles des passes de saison à part : ils se gagnent)
const CATALOGS: Record<StyleKind, { id: string; slug: string; free: boolean; season?: boolean }[]> = {
    "dice-skin": DICE_SKINS,
    "mark-style": MARK_STYLES,
    "disc-style": DISC_STYLES,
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
        expect(diceSkin("dice-hiver").name).toBe("Dés givrés");
        expect(diceSkin(null)).toBe(DICE_SKINS[0]);
        // retiré de la boutique
        expect(diceSkin("dice-jade")).toBe(DICE_SKINS[0]);
        expect(markMaterial("signes-glace")).toBe("ice");
        expect(markMaterial("signes-feu")).toBe("fire");
        expect(markMaterial("signes-inconnu")).toBe("pencil");
        expect(markMaterial(null)).toBe("pencil");
        expect(discMaterial("palets-gemme")).toBe("gem");
        expect(discMaterial("palets-inconnu")).toBe("classic");
        expect(discMaterial(null)).toBe("classic");
    });
});

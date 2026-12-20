import {createHash} from "node:crypto";
import {describe, expect, it} from "vitest";
import {LEVEL_GAMES} from "./levels.js";
import {isSlotHidden, isSlotPlayable, isWorldOpen, SEASON_GAMES, SEASON_LEVEL_COUNT, seasonBadges, seasonSlot, seasonSlots, WORLD_SIZE} from "./seasonLevels.js";

const slots = seasonSlots("hiver-2026");
// place d'un niveau dans la banque de son jeu, de 0 (le plus doux) à 1 (le plus dur)
const rank = (game: string, level: number) => {
    const {levels, tutorial} = LEVEL_GAMES[game]!;
    return (level - tutorial) / (levels.length - tutorial);
};

describe("niveaux de saison", () => {
    it("200 niveaux : chaque monde a les 19 jeux une fois, puis un boss", () => {
        expect(slots).toHaveLength(SEASON_LEVEL_COUNT);
        const games = [...SEASON_GAMES];
        expect(games).toHaveLength(19);
        expect(games.every(game => LEVEL_GAMES[game])).toBe(true);
        for (let world = 1; world <= 10; world++) {
            const inWorld = slots.filter(s => s.world === world);
            expect(inWorld.map(s => s.index)).toEqual(Array.from({length: WORLD_SIZE}, (_, i) => i + 1));
            expect(inWorld.slice(0, 19).map(s => s.game).sort()).toEqual(games);
            expect(inWorld.at(-1)).toMatchObject({boss: true, index: WORLD_SIZE});
            expect(inWorld.filter(s => s.boss)).toHaveLength(1);
        }
    });

    it("le tirage de la saison Hiver publiée ne change jamais, même quand un jeu s'ajoute", () => {
        expect(createHash("sha256").update(JSON.stringify(slots)).digest("hex").slice(0, 16)).toBe("8cccafb61a3b34c6");
    });

    it("grilles prises dans la banque, après le tutoriel, de plus en plus dures d'un monde à l'autre", () => {
        for (const s of slots) {
            const {levels, tutorial} = LEVEL_GAMES[s.game]!;
            expect(s.level).toBeGreaterThan(tutorial);
            expect(s.level).toBeLessThanOrEqual(levels.length);
            if (!s.boss) {
                expect(rank(s.game, s.level)).toBeGreaterThan((s.world - 1) / 10 - 0.01);
                expect(rank(s.game, s.level)).toBeLessThanOrEqual(s.world / 10 + 0.01);
            } else {
                // le boss est plus dur que les niveaux de son monde
                expect(rank(s.game, s.level)).toBeGreaterThan(Math.min(s.world, 9.5) / 10 - 0.01);
            }
        }
    });

    it("le même tirage pour tout le monde, un autre à la saison suivante", () => {
        expect(seasonSlots("hiver-2026")).toBe(slots);
        expect(seasonSlot("hiver-2026", 37)).toEqual(slots[36]);
        expect(seasonSlot("hiver-2026", 0)).toBeUndefined();
        expect(seasonSlot("hiver-2026", 201)).toBeUndefined();
        const next = seasonSlots("printemps-2027");
        expect(next.map(s => `${s.game}:${s.level}`)).not.toEqual(slots.map(s => `${s.game}:${s.level}`));
    });

    it("dans l'ordre : chaque niveau après le précédent, le boss après les 19, le monde suivant après le boss", () => {
        const done = new Set<number>();
        expect(isWorldOpen(1, done)).toBe(true);
        // dans l'ordre : seul le premier niveau est ouvert, les suivants sont cachés
        expect(isSlotPlayable(slots[0]!, done)).toBe(true);
        expect(isSlotPlayable(slots[5]!, done)).toBe(false);
        expect(isSlotHidden(slots[5]!, done)).toBe(true);
        expect(isSlotPlayable(slots[19]!, done)).toBe(false);
        expect(isSlotPlayable(slots[20]!, done)).toBe(false);
        done.add(1);
        expect(isSlotPlayable(slots[1]!, done)).toBe(true);
        expect(isSlotHidden(slots[0]!, done)).toBe(false);
        for (let slot = 2; slot < WORLD_SIZE - 1; slot++) done.add(slot);
        expect(isSlotPlayable(slots[19]!, done)).toBe(false);
        done.add(WORLD_SIZE - 1);
        expect(isSlotPlayable(slots[19]!, done)).toBe(true);
        expect(isWorldOpen(2, done)).toBe(false);
        done.add(20);
        expect(isWorldOpen(2, done)).toBe(true);
        expect(isSlotPlayable(slots[20]!, done)).toBe(true);
    });
});

describe("seasonBadges", () => {
    it("donne le niveau de saison et marque les 200 niveaux réussis", () => {
        const badges = seasonBadges([
            {seasonId: "hiver-2026", xp: 500 * 86 + 20, levelsDone: 200},
            {seasonId: "saison-inconnue", xp: 9000, levelsDone: 3},
        ]);
        expect(badges).toEqual([{id: "hiver-2026", name: "Hiver", year: 2026, level: 87, levelsDone: 200, completed: true}]);
        expect(seasonBadges([{seasonId: "hiver-2026", xp: 0, levelsDone: 199}])[0]).toMatchObject({level: 1, completed: false});
    });
});

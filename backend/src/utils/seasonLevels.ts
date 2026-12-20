import {LEVEL_GAMES} from "./levels.js";
import {seasonById, seasonLevel} from "./seasons.js";

/*
 * Les 200 niveaux de saison (voir docs/plan-saisons.md, phase 4) : 10 mondes de 20 niveaux. Chaque monde a un niveau
 * de chacun des 19 jeux (dans un ordre tiré au sort) puis un boss. Les niveaux se font dans l'ordre : chacun s'ouvre
 * quand le précédent est réussi, et ceux d'après restent cachés (le site ne sait pas encore quel jeu ils sont).
 * - Les grilles sont tirées dans les banques du mode Niveaux (utils/levels.ts, du plus doux au plus retors) : le monde 1
 *   pioche dans le premier dixième de chaque banque, le monde 10 dans le dernier. Le boss est un des 19 jeux, avec une
 *   grille plus dure (la tranche du monde suivant).
 * - Le tirage dépend seulement de la saison : les mêmes niveaux pour tout le monde, d'autres à la saison suivante.
 *   Les banques ne changent jamais (la progression du mode Niveaux est enregistrée par numéro), le tirage non plus.
 * - Le boss s'ouvre après les 19 niveaux de son monde ; battre le boss ouvre le monde suivant.
 * Commun au serveur et au site.
 */

export const SEASON_WORLDS = 10;
export const WORLD_SIZE = 20;
export const SEASON_LEVEL_COUNT = SEASON_WORLDS * WORLD_SIZE;

// Boss battu la première fois : gains de la grille doublés, plus des crédits (le « coffre »)
export const BOSS_XP_MULTIPLIER = 2;
export const BOSS_CHEST_CREDITS = 100;

// Les 19 jeux des saisons, figés : en ajouter un changerait le tirage (et donc les niveaux déjà publiés) et la taille des
// mondes. Un jeu ajouté au mode Niveaux après coup (Mastermind) n'est donc pas dans les saisons.
export const SEASON_GAMES: readonly string[] = [
    "BINERO", "BOUCHON", "BOUCLE", "COLORIA", "DEMINEUR", "DEVIMOT", "ECHELLE", "GALAXIES", "LIENS", "MOTSACASER", "MOTSMELES", "PATURAGES",
    "QUEENS", "RIKUDO", "SHIKAKU", "SUDOKU", "TECTONIC", "TRACE", "TUYAUX",
];

export type SeasonSlot = {
    // numéro du niveau de saison, de 1 à 200
    slot: number;
    world: number;
    // place dans le monde, de 1 à 20 (20 : le boss)
    index: number;
    boss: boolean;
    game: string;
    // niveau de la banque du jeu (mode Niveaux) dont la grille est reprise
    level: number;
};

// Générateur pseudo-aléatoire à graine (mulberry32), la graine tirée du nom de la saison
function seeded(seed: string): (max: number) => number {
    let a = 0;
    for (const c of seed) a = (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0;
    return (max: number) => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max);
    };
}

// Niveau tiré dans la tranche [from, to] (fractions de la banque après le tutoriel) d'un jeu
function pickLevel(game: string, from: number, to: number, random: (max: number) => number): number {
    const {levels, tutorial} = LEVEL_GAMES[game]!;
    const count = levels.length - tutorial;
    const first = tutorial + 1 + Math.floor(from * count);
    const last = Math.max(first, tutorial + Math.floor(to * count));
    return first + random(last - first + 1);
}

const cache = new Map<string, SeasonSlot[]>();

// Les 200 niveaux d'une saison, dans l'ordre (slot 1 à 200)
export function seasonSlots(seasonId: string): SeasonSlot[] {
    const known = cache.get(seasonId);
    if (known) return known;
    const random = seeded(`niveaux:${seasonId}`);
    const slots: SeasonSlot[] = [];
    for (let world = 1; world <= SEASON_WORLDS; world++) {
        const order = [...SEASON_GAMES];
        for (let i = order.length - 1; i > 0; i--) {
            const j = random(i + 1);
            [order[i], order[j]] = [order[j]!, order[i]!];
        }
        const from = (world - 1) / SEASON_WORLDS;
        const to = world / SEASON_WORLDS;
        order.forEach((game, i) => slots.push({
            slot: slots.length + 1, world, index: i + 1, boss: false, game, level: pickLevel(game, from, to, random),
        }));
        // boss : un jeu du monde, dans la tranche du monde suivant (la fin de la banque pour le dernier monde)
        const bossGame = order[random(order.length)]!;
        const bossFrom = Math.min(world, SEASON_WORLDS - 0.5) / SEASON_WORLDS;
        slots.push({
            slot: slots.length + 1, world, index: WORLD_SIZE, boss: true, game: bossGame,
            level: pickLevel(bossGame, bossFrom, Math.min(1, (world + 1) / SEASON_WORLDS), random),
        });
    }
    cache.set(seasonId, slots);
    return slots;
}

export const seasonSlot = (seasonId: string, slot: number): SeasonSlot | undefined =>
    Number.isInteger(slot) ? seasonSlots(seasonId)[slot - 1] : undefined;

// Monde ouvert : le premier, ou celui dont le boss précédent est battu
export function isWorldOpen(world: number, done: ReadonlySet<number>): boolean {
    return world === 1 || done.has((world - 1) * WORLD_SIZE);
}

// Niveaux réussis dans un monde, sans le boss
export function worldProgress(world: number, done: ReadonlySet<number>): number {
    let count = 0;
    for (let i = 1; i < WORLD_SIZE; i++) if (done.has((world - 1) * WORLD_SIZE + i)) count++;
    return count;
}

// Niveau jouable : son monde est ouvert, et le niveau d'avant (dans ce monde) est réussi
export function isSlotPlayable(slot: SeasonSlot, done: ReadonlySet<number>): boolean {
    return isWorldOpen(slot.world, done) && (slot.index === 1 || done.has(slot.slot - 1));
}

// Niveau caché : ni réussi, ni jouable (on ne montre pas encore son jeu)
export const isSlotHidden = (slot: SeasonSlot, done: ReadonlySet<number>): boolean => !done.has(slot.slot) && !isSlotPlayable(slot, done);

// Badge de saison sur le profil : le niveau de saison atteint, et les 200 niveaux de saison réussis
export type SeasonBadge = { id: string; name: string; year: number; level: number; levelsDone: number; completed: boolean };

export function seasonBadges(rows: { seasonId: string; xp: number; levelsDone: number }[]): SeasonBadge[] {
    return rows.flatMap(row => {
        const season = seasonById(row.seasonId);
        if (!season) return [];
        return [{
            id: season.id, name: season.name, year: Number(season.start.slice(0, 4)),
            level: seasonLevel(row.xp), levelsDone: row.levelsDone, completed: row.levelsDone >= SEASON_LEVEL_COUNT,
        }];
    }).sort((a, b) => (seasonById(b.id)!.start).localeCompare(seasonById(a.id)!.start));
}

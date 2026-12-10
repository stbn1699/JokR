import {dailyDate} from "../../backend/src/utils/dailyDate.ts";
import {SEASON_LEVEL_XP, SEASON_MAX_LEVEL, type Season, seasonAt, seasonLevel, seasonShade, seasonXpInLevel} from "../../backend/src/utils/seasons.ts";
import type {XpStep} from "./leveling.ts";

/*
 * Saison en cours côté site (règles communes : backend/src/utils/seasons.ts).
 * Le jour change à minuit, heure de Paris, comme sur le serveur.
 */
export function currentSeason(): Season | undefined {
    return seasonAt(dailyDate());
}

// Pastille d'un niveau de saison : numéro, couleurs, et `top` pour le niveau 100 (teinte spéciale animée)
export function seasonBadge(level: number, season: Season | undefined = currentSeason()) {
    if (!season) return undefined;
    const shade = seasonShade(season, level);
    return {level, bg: shade.bg, ink: shade.ink, top: level >= SEASON_MAX_LEVEL, name: season.name};
}

/**
 * Découpe un gain d'XP de saison en étapes pour la barre de la popup de victoire (comme xpSteps pour le compte) :
 * 500 XP par niveau, et le niveau de saison s'arrête à 100 (la barre reste alors pleine, sans montée de niveau).
 */
export function seasonXpSteps(seasonXp: number, gained: number): XpStep[] {
    const steps: XpStep[] = [];
    let level = seasonLevel(seasonXp);
    let current = seasonXpInLevel(seasonXp);
    let remaining = Math.max(0, gained);
    if (level >= SEASON_MAX_LEVEL) return [{level, from: SEASON_LEVEL_XP, to: SEASON_LEVEL_XP, max: SEASON_LEVEL_XP, levelUp: false}];
    do {
        const needed = SEASON_LEVEL_XP - current;
        if (remaining >= needed) {
            steps.push({level, from: current, to: SEASON_LEVEL_XP, max: SEASON_LEVEL_XP, levelUp: true});
            remaining -= needed;
            level++;
            current = 0;
            // niveau 100 atteint : la barre finit pleine, le surplus ne compte plus
            if (level >= SEASON_MAX_LEVEL) {
                steps.push({level, from: SEASON_LEVEL_XP, to: SEASON_LEVEL_XP, max: SEASON_LEVEL_XP, levelUp: false});
                break;
            }
        } else {
            steps.push({level, from: current, to: current + remaining, max: SEASON_LEVEL_XP, levelUp: false});
            remaining = 0;
        }
    } while (remaining > 0 || steps[steps.length - 1]!.levelUp);
    return steps;
}

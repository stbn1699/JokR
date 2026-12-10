import {dailyDate} from "../../backend/src/utils/dailyDate.ts";
import {SEASON_MAX_LEVEL, type Season, seasonAt, seasonShade} from "../../backend/src/utils/seasons.ts";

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

import {type CSSProperties, useMemo} from "react";
import {avatarDesign} from "../../Services/avatar.ts";
import {LEVEL_TIER_NAMES, levelTier} from "../../Services/leveling.ts";
import {seasonBadge} from "../../Services/seasons.ts";
import "./Avatar.scss";

/**
 * Icône de profil générée à partir de sa graine (voir Services/avatar.ts), style plat :
 * fond uni, gros blocs carrés collés les uns aux autres.
 * - size : côté en rem, contour compris (le SVG s'adapte, net à toutes les tailles)
 * - seed absent (ancien compte, chargement) : on se rabat sur le pseudo
 * - level : niveau du compte, qui donne le contour (pierre, cuivre… platine ; sans level : pas de contour)
 * - showLevel : pastille en bas à droite. Pendant une saison, elle montre le niveau de saison (`season`, 1 si
 *   absent) aux couleurs de la saison ; entre deux saisons, le niveau du compte aux couleurs du contour.
 */
type AvatarProps = {
    seed: string | null | undefined;
    fallback?: string;
    size?: number;
    className?: string;
    title?: string;
    level?: number | undefined;
    showLevel?: boolean;
    // niveau de saison du joueur (null ou absent : 1 pendant une saison)
    season?: number | null | undefined;
};

// Grille 5×5 dans le carré 100×100, avec une marge autour
const MARGIN = 12;
const CELL = (100 - 2 * MARGIN) / 5;

export default function Avatar({seed, fallback = "jokr", size = 2.5, className = "", title, level, showLevel = false, season}: AvatarProps) {
    const key = seed || fallback;
    const design = useMemo(() => avatarDesign(key), [key]);
    const label = title ?? "Icône de profil";

    const icon = (
        <svg className={level === undefined ? `avatar ${className}` : "avatar"} viewBox="0 0 100 100"
             width={level === undefined ? `${size}rem` : "100%"} height={level === undefined ? `${size}rem` : "100%"}
             role="img" aria-label={label} shapeRendering="crispEdges">
            {title && <title>{title}</title>}
            <rect width="100" height="100" fill={design.background}/>
            {design.cells.map(c => (
                // un poil plus grand que la case : pas de fine ligne entre deux blocs voisins
                <rect key={`${c.x}-${c.y}`}
                      x={MARGIN + c.x * CELL} y={MARGIN + c.y * CELL}
                      width={CELL + 0.4} height={CELL + 0.4}
                      fill={design.color}/>
            ))}
        </svg>
    );
    if (level === undefined) return icon;

    const tier = levelTier(level);
    const badge = showLevel ? seasonBadge(season ?? 1) : undefined;
    return (
        <span className={`avatar-frame tier-${tier} ${className}`} style={{"--avatar-size": `${size}rem`} as CSSProperties}
              title={title ? undefined : `Niveau ${level} · ${LEVEL_TIER_NAMES[tier]}`}>
            {icon}
            {showLevel && (badge
                ? <span className={`avatar-level season ${badge.top ? "season-top" : ""}`}
                        style={{"--plate": badge.bg, "--ink": badge.ink} as CSSProperties}
                        aria-label={`Niveau de saison ${badge.level} (${badge.name})`}>{badge.level}</span>
                : <span className="avatar-level" aria-label={`Niveau ${level}`}>{level}</span>)}
        </span>
    );
}

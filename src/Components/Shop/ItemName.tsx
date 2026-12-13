/**
 * Nom d'un objet de la boutique (fond, motif, couleur, effet de victoire, dés, tapis, billard, jetons, bille de Plinko),
 * avec son aperçu. Sert aux ventes de la console d'administration et aux récompenses des codes cadeaux.
 */

import {
    DEFAULT_BACKGROUND,
    DEFAULT_PATTERN_COLORS,
    findAnimatedBackground,
    findGradient,
    gradientCss,
    parsePatternBackground,
    PATTERN_COLORS,
    patternCss,
    PATTERNS,
} from "../../Services/shopCatalog.ts";
import {plinkoBallFile, usePlinkoBalls} from "../../Services/plinkoBalls.ts";
import {chipFile, useChipSets} from "../../Services/chipSets.ts";
import {findImageBackground, imageCss, useImageBackgrounds} from "../../Services/imageBackgrounds.ts";
import {findVictoryEffect} from "../../Services/victoryEffects.ts";
import {findDiceSkin} from "../../Services/diceSkins.ts";
import {findYamsFelt} from "../../Services/yamsFelts.ts";
import {findPoolStyle} from "../../Services/poolStyles.ts";

// Nom d'un objet (fond ou bille de Plinko), avec son aperçu
export default function ItemName({id}: { id: string | null }) {
    const balls = usePlinkoBalls();
    const chipSets = useChipSets();
    const imageSets = useImageBackgrounds();
    const victory = findVictoryEffect(id);
    if (victory) return <span className="stats-item">Effet {victory.name.toLowerCase()}</span>;
    const dice = findDiceSkin(id);
    if (dice) return <span className="stats-item">Dés {dice.name.toLowerCase()}</span>;
    const felt = findYamsFelt(id);
    if (felt) return <span className="stats-item">Tapis du Yams {felt.name.toLowerCase()}</span>;
    const pool = findPoolStyle(id);
    if (pool) return <span className="stats-item">{pool}</span>;
    const animated = findAnimatedBackground(id);
    if (animated) return <span className="stats-item"><i className="stats-swatch" style={{background: animated.base}}/>{animated.name} (animé)</span>;
    // motif, couleur de motif, ou fond à motif porté (« pat:pois/rubis/nuit »)
    const pattern = PATTERNS.find(p => p.id === id);
    const color = PATTERN_COLORS.find(c => c.id === id);
    const worn = parsePatternBackground(id);
    if (pattern || color || worn) {
        const css = pattern ? patternCss(pattern.slug, ...DEFAULT_PATTERN_COLORS, {size: 8, veil: false})
            : color ? color.hex : patternCss(worn!.pattern.slug, worn!.color1.slug, worn!.color2.slug, {size: 8, veil: false});
        const name = pattern ? `Motif ${pattern.name.toLowerCase()}` : color ? `Couleur ${color.name.toLowerCase()}`
            : `${worn!.pattern.name} ${worn!.color1.name.toLowerCase()} et ${worn!.color2.name.toLowerCase()}`;
        return <span className="stats-item"><i className="stats-swatch" style={{background: css}}/>{name}</span>;
    }
    if (id?.startsWith("bg:")) {
        const image = findImageBackground(id, imageSets);
        return (
            <span className="stats-item">
                {image && <i className="stats-swatch" style={{background: imageCss(image.file)}}/>}
                {image ? image.name : id}
            </span>
        );
    }
    if (id?.startsWith("chips:")) {
        const set = chipSets?.sets.find(s => s.id === id);
        return (
            <span className="stats-item">
                <img className="stats-ball" src={chipFile(100, id, chipSets)} alt=""/>
                {set ? `Jetons ${set.name.toLowerCase()}` : id}
            </span>
        );
    }
    if (id?.startsWith("ball:")) {
        const ball = balls?.sets.flatMap(s => s.balls.map(b => ({...b, setName: s.name}))).find(b => b.id === id);
        return (
            <span className="stats-item">
                <img className="stats-ball" src={plinkoBallFile(id, balls)} alt=""/>
                {ball ? `Bille ${ball.name.toLowerCase()} (${ball.setName.toLowerCase()})` : id}
            </span>
        );
    }
    const gradient = id === null ? DEFAULT_BACKGROUND : findGradient(id);
    const kind = id === null ? "" : id.startsWith("tier-") ? " (niveau)" : "";
    return (
        <span className="stats-item">
            {gradient && <i className="stats-swatch" style={{background: gradientCss(gradient)}}/>}
            {gradient ? gradient.name : id}{kind}
        </span>
    );
}

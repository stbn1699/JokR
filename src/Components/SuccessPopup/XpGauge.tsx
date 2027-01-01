import "./XpGauge.scss";
import "../Avatar/Avatar.scss";
import {useEffect, useState} from "react";
import {FaSnowflake} from "react-icons/fa";
import {LEVEL_TIER_NAMES, levelTier} from "../../Services/leveling.ts";
import {seasonBadge} from "../../Services/seasons.ts";
import {SEASON_MAX_LEVEL, type Season} from "../../../backend/src/utils/seasons.ts";
import {sound} from "../../Services/sound.ts";
import {type GaugeStep, START_DELAY_MS} from "./gaugeSteps.ts";

// Durées de l'animation (ms)
const FILL_MS = 900;
const LEVEL_UP_PAUSE_MS = 900;
// Bonus du multiplicateur : remplissage doré, puis le bleu le recouvre
const BONUS_FILL_MS = 650;
const SWEEP_MS = 700;

// start → base (gain de base) → awaitBonus (attend le « ×2 ») → bonus (en doré)
// → sweep (le gain recouvre le doré) → levelUp (niveau suivant)
type Phase = "start" | "base" | "awaitBonus" | "bonus" | "sweep" | "levelUp";
const PHASE_RANK: Record<Phase, number> = {start: 0, base: 1, awaitBonus: 2, bonus: 3, sweep: 4, levelUp: 5};

type Props = {
    steps: GaugeStep[];
    // Le « ×2 » est arrivé (ou il n'y en a pas) : le bonus peut se remplir
    bonusReady: boolean;
    // Jauge du niveau de saison, givrée ; absente : niveau du compte
    season?: Season;
    // Sans son de montée de niveau (l'autre jauge le joue déjà)
    quiet?: boolean;
};

/**
 * Jauge d'XP de la popup de victoire : pastille du niveau, nom, XP et barre qui se remplit.
 * - Saison : encadré givré, 500 XP par niveau, jusqu'au 100
 * - Compte : pastille aux couleurs du contour de l'icône de profil (LEVEL_TIERS)
 * Si le gain fait monter de niveau, la barre finit pleine, « +1 niveau » s'affiche, puis elle repart sur le suivant.
 */
export default function XpGauge({steps, bonusReady, season, quiet = false}: Props) {
    const [stepIndex, setStepIndex] = useState(0);
    const [phase, setPhase] = useState<Phase>("start");

    useEffect(() => {
        const step = steps[stepIndex];
        if (!step) return;
        const hasBonus = step.baseEnd < step.to;

        let timer: number | undefined;
        if (phase === "start") {
            timer = window.setTimeout(() => setPhase("base"), stepIndex === 0 ? START_DELAY_MS : 50);
        } else if (phase === "base" && (hasBonus || step.levelUp)) {
            // rien à remplir sur ce niveau (bonus seulement) : on passe directement
            const wait = step.baseEnd > step.from ? FILL_MS : 0;
            timer = window.setTimeout(() => setPhase(hasBonus ? "awaitBonus" : "levelUp"), wait);
        } else if (phase === "awaitBonus" && bonusReady) {
            timer = window.setTimeout(() => setPhase("bonus"), 30);
        } else if (phase === "bonus") {
            timer = window.setTimeout(() => setPhase("sweep"), BONUS_FILL_MS);
        } else if (phase === "sweep" && step.levelUp) {
            timer = window.setTimeout(() => setPhase("levelUp"), SWEEP_MS);
        } else if (phase === "levelUp") {
            if (!quiet) sound.play("levelUp");
            timer = window.setTimeout(() => {
                setStepIndex(i => i + 1);
                setPhase("start");
            }, LEVEL_UP_PAUSE_MS);
        }
        return () => window.clearTimeout(timer);
    }, [steps, stepIndex, phase, bonusReady, quiet]);

    const step = steps[stepIndex];
    if (!step) return null;

    const pct = (n: number) => `${(n / step.max) * 100}%`;
    const rank = PHASE_RANK[phase];
    const hasBonus = step.baseEnd < step.to;
    const baseShown = rank >= PHASE_RANK.base;
    const bonusShown = hasBonus && rank >= PHASE_RANK.bonus;
    const sweepShown = hasBonus && rank >= PHASE_RANK.sweep;
    const levelsGained = steps.slice(0, stepIndex + (phase === "levelUp" ? 1 : 0)).filter(s => s.levelUp).length;
    // dès que la barre est pleine, on affiche le niveau atteint
    const level = phase === "levelUp" ? step.level + 1 : step.level;
    const maxed = !!season && level >= SEASON_MAX_LEVEL;
    const badge = season && seasonBadge(level, season);
    const tier = levelTier(level);
    const shownXp = bonusShown ? step.to : baseShown ? step.baseEnd : step.from;

    return (
        <div className={`xp-gauge ${season ? "season" : "account"} ${maxed ? "maxed" : ""}`}>
            {season && (
                <span className="xp-gauge-frost" aria-hidden>{Array.from({length: 10}, (_, i) => <i key={i}/>)}</span>
            )}
            {badge ? (
                <span className={`xp-gauge-badge ${badge.top ? "top" : ""}`} style={{background: badge.bg, color: badge.ink}} key={level}>{level}</span>
            ) : (
                <span className={`xp-gauge-badge avatar-frame tier-${tier}`} title={`Contour ${LEVEL_TIER_NAMES[tier]}`} key={level}><b>{level}</b></span>
            )}
            <div className="xp-gauge-main">
                <div className="xp-gauge-head">
                    <span className="xp-gauge-name">
                        {season ? <><FaSnowflake aria-hidden/> Saison {season.name}</> : "Niveau global"}
                    </span>
                    {levelsGained > 0 && <span className="xp-gauge-up" key={levelsGained}>+{levelsGained}<span> niveau{levelsGained > 1 ? "x" : ""}</span></span>}
                    <span className="xp-gauge-numbers">{maxed ? "Niveau max" : `${shownXp} / ${step.max}`}</span>
                </div>
                <div className="xp-gauge-track" aria-hidden>
                    {/* XP déjà acquise sur ce niveau */}
                    <div className="xp-gauge-current" style={{width: pct(step.from)}}/>
                    {/* Bonus du multiplicateur : d'abord doré, sous la barre du gain... */}
                    {hasBonus && (
                        <div key={`bonus-${stepIndex}`} className="xp-gauge-bonus"
                             style={{
                                 left: pct(step.baseEnd),
                                 width: bonusShown ? pct(step.to - step.baseEnd) : "0%",
                                 transitionDuration: `${BONUS_FILL_MS}ms`,
                             }}/>
                    )}
                    {/* ... puis le gain s'allonge par-dessus (nouvel élément à chaque niveau, pour repartir de zéro) */}
                    <div key={`gain-${stepIndex}`} className={`xp-gauge-gain ${sweepShown ? "sweeping" : ""}`}
                         style={{
                             left: pct(step.from),
                             width: sweepShown ? pct(step.to - step.from) : baseShown ? pct(step.baseEnd - step.from) : "0%",
                             transitionDuration: `${sweepShown ? SWEEP_MS : FILL_MS}ms`,
                             transitionTimingFunction: sweepShown ? "cubic-bezier(.45, 0, .4, 1)" : undefined,
                         }}/>
                </div>
            </div>
        </div>
    );
}

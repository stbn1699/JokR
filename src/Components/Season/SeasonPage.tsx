/**
 * Passe de saison (/saison) : les 100 niveaux de la saison en cours et ce que chacun donne (voir backend/src/utils/seasons.ts).
 * - En haut : la saison, les jours qui restent, le niveau de saison (pastille aux couleurs de la saison) et la barre d'XP
 * - La piste : 10 rangées de 10 niveaux ; chaque dizaine se termine par l'objet de la saison (grande case)
 * - Les récompenses sont remises toutes seules en montant de niveau ; en ouvrant la page, celles qui restaient
 *   (par exemple pour l'XP reprise depuis le début de la saison) sont remises et listées en haut
 * - Un objet gagné se met tout de suite depuis sa case (ou plus tard dans Personnaliser)
 */

import "./SeasonPage.scss";
import {type CSSProperties, type ReactNode, useEffect, useState} from "react";
import {Link} from "react-router-dom";
import {FaCheck, FaCoins, FaGift, FaLock, FaSyncAlt} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import {ApiError} from "../../api/api.ts";
import {type GrantedSeasonReward, type SeasonPage as SeasonData, seasonService} from "../../Services/season.service.ts";
import {currentSeason, seasonBadge} from "../../Services/seasons.ts";
import {
    SEASON_ITEM_FALLBACK,
    SEASON_ITEMS,
    SEASON_LEVEL_XP,
    SEASON_MAX_LEVEL,
    type SeasonItemId,
    seasonReward,
    seasonXpInLevel,
} from "../../../backend/src/utils/seasons.ts";
import {dailyDate} from "../../../backend/src/utils/dailyDate.ts";
import {gradientCss, patternCss, PATTERN_COLORS, SEASON_GRADIENTS} from "../../Services/shopCatalog.ts";
import {DICE_SKINS} from "../../Services/diceSkins.ts";
import AnimatedBackground from "../Shop/AnimatedBackground.tsx";
import {VictoryThumb} from "../Shop/VictoryArt.tsx";
import {DiceThumb} from "../Shop/DiceArt.tsx";
import Loader from "../Loader/Loader.tsx";

const fr = (n: number) => n.toLocaleString("fr-FR");

// Ce que personnalise chaque sorte d'objet, et la page de la boutique où le mettre
const KIND_INFO: Record<(typeof SEASON_ITEMS)[SeasonItemId]["kind"], { what: string; shop: string }> = {
    "background": {what: "Fond du site", shop: "/boutique/fonds/hiver"},
    "pattern": {what: "Motif de fond", shop: "/boutique/fonds/motifs"},
    "pattern-color": {what: "Couleur de motif", shop: "/boutique/fonds/motifs"},
    "victory-effect": {what: "Effet de victoire", shop: "/boutique/victoire"},
    "dice-skin": {what: "Dés du Yams", shop: "/boutique/des"},
    "plinko-ball": {what: "Bille de Plinko", shop: "/boutique/plinko/hiver"},
    "chip-set": {what: "Jetons du casino", shop: "/boutique/jetons"},
};

// Petite image d'un objet du passe
function ItemThumb({id}: { id: SeasonItemId }) {
    const {kind} = SEASON_ITEMS[id];
    if (id.startsWith("anim-")) return <AnimatedBackground id={id} className="season-thumb"/>;
    if (kind === "background") {
        const gradient = SEASON_GRADIENTS.find(g => g.id === id);
        return <span className="season-thumb" style={{background: gradient ? gradientCss(gradient) : undefined}}/>;
    }
    if (kind === "pattern") return <span className="season-thumb" style={{background: patternCss(id.replace(/^pattern-/, ""), "nuit", "glacier", {size: 18, veil: false})}}/>;
    if (kind === "pattern-color") {
        return <span className="season-thumb" style={{background: PATTERN_COLORS.find(c => c.id === id)?.hex}}/>;
    }
    if (kind === "victory-effect") return <VictoryThumb slug={id.replace(/^victory-/, "")} className="season-thumb"/>;
    if (kind === "dice-skin") {
        const skin = DICE_SKINS.find(s => s.id === id);
        return skin ? <span className="season-thumb season-thumb-dice"><DiceThumb skin={skin}/></span> : null;
    }
    if (kind === "plinko-ball") return <span className="season-thumb season-thumb-img"><img src={`/plinko_ball/${id.slice("ball:".length)}.svg`} alt=""/></span>;
    return <span className="season-thumb season-thumb-img"><img src={`/chips/${id.slice("chips:".length)}/100.svg`} alt=""/></span>;
}

// Ce que donne un niveau, en peu de place
function RewardContent({level}: { level: number }): ReactNode {
    const season = currentSeason();
    const reward = season ? seasonReward(season, level) : undefined;
    if (!reward) return <span className="season-reward-start">Départ</span>;
    if (reward.item) return <ItemThumb id={reward.item}/>;
    if (reward.spins) return <span className="season-reward-line spins"><FaSyncAlt aria-hidden/> +{reward.spins} tour</span>;
    return <span className="season-reward-line credits"><FaCoins aria-hidden/> {fr(reward.credits ?? 0)}</span>;
}

// Résumé des récompenses remises d'un coup : crédits, tours de roue, puis les objets gagnés
function grantedSummary(rewards: GrantedSeasonReward[]): string[] {
    const credits = rewards.reduce((n, r) => n + r.credits, 0);
    const spins = rewards.reduce((n, r) => n + r.spins, 0);
    return [
        ...credits > 0 ? [`${fr(credits)} crédits`] : [],
        ...spins > 0 ? [spins > 1 ? `${spins} tours de roue en plus` : "1 tour de roue en plus"] : [],
        ...rewards.flatMap(r => r.item ? [SEASON_ITEMS[r.item].name] : []),
    ];
}

// Jours qui restent jusqu'à la fin de la saison (dernier jour compris)
function daysLeft(end: string): number {
    const today = Date.parse(`${dailyDate()}T00:00:00Z`);
    return Math.max(0, Math.round((Date.parse(`${end}T00:00:00Z`) - today) / 86_400_000) + 1);
}

const formatDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", {day: "numeric", month: "long"});

export default function SeasonPage() {
    const auth = useAuth();
    const season = currentSeason();
    const [data, setData] = useState<SeasonData | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!auth.isLoggedIn) return;
        const controller = new AbortController();
        seasonService.current(controller.signal)
            .then(page => {
                setData(page);
                if (page.season !== null && page.credits !== null) auth.setCredits(page.credits);
            })
            .catch(err => {
                if (!controller.signal.aborted) setError(err instanceof ApiError ? err.message : "Le passe de saison n'a pas pu être chargé.");
            });
        return () => controller.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule lecture par visite (elle remet les récompenses)
    }, [auth.isLoggedIn]);

    if (!season) {
        return (
            <main className="season-page">
                <section className="season-empty">
                    <h1>Passe de saison</h1>
                    <p>Pas de saison en cours : la prochaine commence bientôt.</p>
                </section>
            </main>
        );
    }

    if (!auth.isLoggedIn) {
        return (
            <main className="season-page">
                <section className="season-empty">
                    <h1>Saison {season.name}</h1>
                    <p>Connecte-toi pour suivre ton passe de saison et gagner ses récompenses.</p>
                    <Link to="/login" className="season-button">Se connecter</Link>
                </section>
            </main>
        );
    }

    if (error) return <main className="season-page"><p className="season-error" role="alert">{error}</p></main>;
    if (!data) return <main className="season-page"><Loader/></main>;

    const page = data.season !== null ? data : {level: 1, xp: 0, rewardedLevel: 1, bonusSpins: 0, rewards: []};
    const badge = seasonBadge(page.level, season)!;
    const inLevel = seasonXpInLevel(page.xp);
    const done = page.level >= SEASON_MAX_LEVEL;
    const left = daysLeft(season.end);
    const nextItem = season.items.findIndex((_, i) => (i + 1) * 10 > page.level);

    return (
        <main className="season-page">
            <header className="season-head">
                <div className="season-head-title">
                    <small>Passe de saison</small>
                    <h1>Saison {season.name}</h1>
                    <p>Du {formatDay(season.start)} au {formatDay(season.end)} · {left > 1 ? `encore ${left} jours` : "dernier jour"}</p>
                </div>

                <div className="season-head-level">
                    <span className={`season-badge ${badge.top ? "top" : ""}`} style={{"--plate": badge.bg, "--ink": badge.ink} as CSSProperties}>
                        {page.level}
                    </span>
                    <div className="season-head-bar">
                        <span>Niveau {page.level}{done ? " · passe terminé !" : ` · ${fr(inLevel)} / ${fr(SEASON_LEVEL_XP)} XP`}</span>
                        <div className="season-bar" role="progressbar" aria-valuemin={0} aria-valuemax={SEASON_LEVEL_XP} aria-valuenow={inLevel}>
                            <span style={{width: `${(inLevel / SEASON_LEVEL_XP) * 100}%`}}/>
                        </div>
                        <small>
                            Toute l'XP gagnée compte, dans tous les jeux.
                            {nextItem >= 0 && ` Prochain objet au niveau ${(nextItem + 1) * 10}.`}
                            {page.bonusSpins > 0 && <> · <Link to="/hasard">{page.bonusSpins} tour{page.bonusSpins > 1 ? "s" : ""} de roue en plus</Link></>}
                        </small>
                    </div>
                </div>
            </header>

            {page.rewards.length > 0 && (
                <section className="season-granted" aria-live="polite">
                    <h2><FaGift aria-hidden/> Récompenses reçues</h2>
                    <p>
                        {page.rewards.length > 1
                            ? `Niveaux ${page.rewards[0]!.level} à ${page.rewards.at(-1)!.level}`
                            : `Niveau ${page.rewards[0]!.level}`} : {grantedSummary(page.rewards).join(" · ")}
                    </p>
                    <small>Un objet déjà à toi est remplacé par {fr(SEASON_ITEM_FALLBACK)} crédits.</small>
                </section>
            )}

            <section className="season-track" aria-label="Les 100 niveaux du passe">
                {Array.from({length: SEASON_MAX_LEVEL / 10}, (_, row) => (
                    <div key={row} className="season-row">
                        {Array.from({length: 10}, (_, i) => {
                            const level = row * 10 + i + 1;
                            const reached = level <= page.level;
                            const claimed = level <= page.rewardedLevel;
                            const item = level % 10 === 0 ? season.items[level / 10 - 1] as SeasonItemId : undefined;
                            const state = level === page.level ? "current" : reached ? "reached" : "locked";
                            return (
                                <div key={level} className={`season-cell ${state} ${item ? "item" : ""}`}
                                     title={item ? `${SEASON_ITEMS[item].name} · ${KIND_INFO[SEASON_ITEMS[item].kind].what}` : undefined}>
                                    <span className="season-cell-level">{level}</span>
                                    <span className="season-cell-reward"><RewardContent level={level}/></span>
                                    {item && <span className="season-cell-name">{SEASON_ITEMS[item].name}</span>}
                                    {item && claimed && <Link to={KIND_INFO[SEASON_ITEMS[item].kind].shop} className="season-cell-use">Utiliser</Link>}
                                    <span className="season-cell-state" aria-hidden>{claimed && level > 1 ? <FaCheck/> : !reached ? <FaLock/> : null}</span>
                                </div>
                            );
                        })}
                    </div>
                ))}
            </section>
        </main>
    );
}

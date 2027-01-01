/**
 * Passe de saison (/saison), façon passe de combat, sur un fond d'hiver (voir backend/src/utils/seasons.ts).
 * - En haut : la saison, les jours qui restent, le niveau de saison et sa barre d'XP ; à droite, en vitrine, le
 *   prochain objet à gagner (ou celui de la page affichée)
 * - Les 200 niveaux d'hiver, en grand bandeau
 * - La piste : 10 pages de 10 niveaux (cartes colorées selon leur rareté), la page du niveau en cours d'abord ;
 *   chaque page se termine par l'objet de la saison
 * - Une récompense atteinte attend qu'on la récupère : sa carte brille, on clique dessus (ou « Tout récupérer ») et
 *   ce qu'on vient de gagner est résumé en haut
 * - Téléphone : tout tient presque sur un écran. Pas de vitrine, l'objet de la page est une carte large sous les neuf
 *   autres ; on glisse le doigt sur les cartes pour changer de page, et le gain s'affiche dans une bulle en bas
 */

import {sound} from "../../Services/sound.ts";
import "./SeasonPage.scss";
import {type CSSProperties, type ReactNode, type TouchEvent, useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {FaCheck, FaChevronLeft, FaChevronRight, FaCoins, FaGift, FaLock, FaMountain, FaSnowflake, FaStar, FaSyncAlt, FaTicketAlt} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import {ApiError} from "../../api/api.ts";
import {type GrantedSeasonReward, SEASON_CLAIMED_EVENT, SEASON_PATH, type SeasonLevels, type SeasonPage as SeasonData, seasonService} from "../../Services/season.service.ts";
import {confetti} from "../Confetti/Confetti.tsx";
import {currentSeason, seasonBadge} from "../../Services/seasons.ts";
import {
    pendingLevels,
    SEASON_ITEM_FALLBACK,
    SEASON_ITEMS,
    SEASON_LEVEL_XP,
    SEASON_MAX_LEVEL,
    type SeasonItemId,
    type SeasonRarity,
    seasonRarity,
    type SeasonReward,
    seasonReward,
    seasonXpInLevel,
} from "../../../backend/src/utils/seasons.ts";
import {dailyDate} from "../../../backend/src/utils/dailyDate.ts";
import {SEASON_LEVEL_COUNT} from "../../../backend/src/utils/seasonLevels.ts";
import {gradientCss, patternCss, PATTERN_COLORS, SEASON_GRADIENTS} from "../../Services/shopCatalog.ts";
import {DICE_SKINS} from "../../Services/diceSkins.ts";
import AnimatedBackground from "../Shop/AnimatedBackground.tsx";
import {VictoryThumb} from "../Shop/VictoryArt.tsx";
import {DiceThumb} from "../Shop/DiceArt.tsx";
import Loader from "../Loader/Loader.tsx";
import WinterBackdrop from "./WinterBackdrop.tsx";

const fr = (n: number) => n.toLocaleString("fr-FR");

// Ce que personnalise chaque sorte d'objet, et la page de la boutique où le mettre
const KIND_INFO: Record<(typeof SEASON_ITEMS)[SeasonItemId]["kind"], { what: string; shop: string }> = {
    "background": {what: "Fond du site", shop: "/boutique/fonds/hiver"},
    "pattern": {what: "Motif de fond", shop: "/boutique/fonds/motifs"},
    "pattern-color": {what: "Couleur de motif", shop: "/boutique/fonds/motifs"},
    "victory-effect": {what: "Effet de victoire", shop: "/boutique/victoire"},
    "dice-skin": {what: "Dés du Yams", shop: "/personnaliser?rubrique=des"},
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

const RARITY_NAME: Record<SeasonRarity, string> = {common: "Commun", rare: "Rare", epic: "Épique", legendary: "Légendaire", mythic: "Mythique"};

// Ce que donne une récompense, en mots
function rewardLabel(reward: SeasonReward): { amount: string; what: string } {
    if (reward.item) return {amount: SEASON_ITEMS[reward.item].name, what: KIND_INFO[SEASON_ITEMS[reward.item].kind].what};
    if (reward.tickets) return {amount: `×${reward.tickets}`, what: reward.tickets > 1 ? "Tickets de loterie" : "Ticket de loterie"};
    if (reward.spins) return {amount: `×${reward.spins}`, what: reward.spins > 1 ? "Tours de roue" : "Tour de roue"};
    if (reward.xp) return {amount: `+${fr(reward.xp)}`, what: "XP du compte"};
    return {amount: fr(reward.credits ?? 0), what: "Crédits"};
}

// Image d'une récompense : l'objet, ou une grosse icône (pile de crédits, ticket, roue, étoile d'XP)
function RewardArt({reward}: { reward: SeasonReward }): ReactNode {
    if (reward.item) return <ItemThumb id={reward.item}/>;
    if (reward.tickets) return <span className="bp-icon tickets"><FaTicketAlt/></span>;
    if (reward.spins) return <span className="bp-icon spins"><FaSyncAlt/></span>;
    if (reward.xp) return <span className="bp-icon xp"><FaStar/></span>;
    return <span className={`bp-icon credits ${(reward.credits ?? 0) >= 100 ? "chest" : ""}`}><FaCoins/></span>;
}

// Résumé des récompenses remises d'un coup : crédits, XP, tickets, tours de roue, puis les objets gagnés
function grantedSummary(rewards: GrantedSeasonReward[]): string[] {
    const sum = (key: "credits" | "spins" | "tickets" | "xp") => rewards.reduce((n, r) => n + r[key], 0);
    const [credits, xp, tickets, spins] = [sum("credits"), sum("xp"), sum("tickets"), sum("spins")];
    return [
        ...credits > 0 ? [`${fr(credits)} crédits`] : [],
        ...xp > 0 ? [`${fr(xp)} XP`] : [],
        ...tickets > 0 ? [`${tickets} ticket${tickets > 1 ? "s" : ""} de loterie`] : [],
        ...spins > 0 ? [`${spins} tour${spins > 1 ? "s" : ""} de roue`] : [],
        ...rewards.flatMap(r => r.item ? [SEASON_ITEMS[r.item].name] : []),
    ];
}

// Jours qui restent jusqu'à la fin de la saison (dernier jour compris)
function daysLeft(end: string): number {
    const today = Date.parse(`${dailyDate()}T00:00:00Z`);
    return Math.max(0, Math.round((Date.parse(`${end}T00:00:00Z`) - today) / 86_400_000) + 1);
}

// Carte d'un niveau de la piste : verrouillée, à récupérer (elle brille, on clique dessus), ou récupérée
// xpLeft : XP à gagner avant ce niveau (affichée sur la carte large de l'objet, sur téléphone)
function TierCard({level, current, xpLeft, claimed, busy, onClaim}: {
    level: number; current: number; xpLeft: number; claimed: boolean; busy: boolean; onClaim: (level: number) => void;
}) {
    const season = currentSeason()!;
    const reward = seasonReward(season, level);
    const rarity = seasonRarity(level);
    const reached = level <= current;
    const state = level === current ? "current" : reached ? "reached" : "locked";
    const claimable = reached && !claimed && !!reward;
    if (!reward) {
        return (
            <li className={`bp-card start ${state}`}>
                <span className="bp-card-art"><FaSnowflake className="bp-start-flake"/></span>
                <span className="bp-card-amount">Départ</span>
                <span className="bp-card-level">1</span>
            </li>
        );
    }
    const {amount, what} = rewardLabel(reward);
    const item = reward.item;
    const body = (
        <>
            <span className="bp-card-rarity">{RARITY_NAME[rarity]}</span>
            <span className="bp-card-art"><RewardArt reward={reward}/></span>
            <span className="bp-card-amount">{amount}</span>
            <span className="bp-card-what">{what}{level === SEASON_MAX_LEVEL && reward.credits ? ` + ${fr(reward.credits)} crédits` : ""}</span>
            {item && claimed && <Link to={KIND_INFO[SEASON_ITEMS[item].kind].shop} className="bp-card-use">Utiliser</Link>}
            {item && !reached && <span className="bp-card-left">Encore {fr(xpLeft)} XP</span>}
            {claimable && <span className="bp-card-claim">{busy ? "…" : "Récupérer"}</span>}
            <span className="bp-card-level">{level}</span>
            {claimed && <span className="bp-card-check" aria-label="Récupéré"><FaCheck/></span>}
            {state === "locked" && <span className="bp-card-lock" aria-hidden><FaLock/></span>}
        </>
    );
    const title = `Niveau ${level} · ${RARITY_NAME[rarity]} · ${amount} (${what})`;
    return (
        <li className={`bp-card ${rarity} ${state} ${item ? "item" : ""} ${claimable ? "claimable" : ""} ${claimed ? "claimed" : ""}`} title={title}>
            {claimable ? (
                <button type="button" className="bp-card-button" disabled={busy} onClick={() => onClaim(level)}
                        aria-label={`Récupérer la récompense du niveau ${level} : ${amount} ${what}`}>
                    {body}
                </button>
            ) : body}
        </li>
    );
}

// Glissement du doigt pris pour un changement de page : assez long, et bien plus horizontal que vertical (px)
const SWIPE_MIN = 45;

// Lendemain d'un jour (AAAA-MM-JJ)
const nextDay = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

const formatDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", {day: "numeric", month: "long"});

export default function SeasonPage() {
    const auth = useAuth();
    const season = currentSeason();
    const [data, setData] = useState<SeasonData | null>(null);
    const [levels, setLevels] = useState<SeasonLevels | null>(null);
    const [error, setError] = useState<string | null>(null);
    // page de la piste affichée (0 : niveaux 1 à 10) ; par défaut la première où une récompense attend
    const [page, setPage] = useState<number | null>(null);
    // ce qui vient d'être récupéré (résumé en haut), et la récupération en cours (un niveau, ou "all")
    const [granted, setGranted] = useState<GrantedSeasonReward[]>([]);
    const [claiming, setClaiming] = useState<number | "all" | null>(null);
    const grantedRef = useRef<HTMLElement | null>(null);
    // début du glissement du doigt sur les cartes
    const touchStart = useRef<{ x: number; y: number } | null>(null);

    useEffect(() => {
        if (!auth.isLoggedIn) return;
        const controller = new AbortController();
        seasonService.current(controller.signal)
            .then(setData)
            .catch(err => {
                if (!controller.signal.aborted) setError(err instanceof ApiError ? err.message : "Le passe de saison n'a pas pu être chargé.");
            });
        seasonService.levels(controller.signal).then(setLevels).catch(() => undefined);
        return () => controller.abort();
    }, [auth.isLoggedIn]);

    // Récupère une récompense (ou toutes celles qui attendent) : la page se met à jour, le gain s'affiche en haut
    const claim = async (level?: number) => {
        if (claiming !== null) return;
        setClaiming(level ?? "all");
        try {
            const result = await seasonService.claim(level);
            sound.game("claim");
            setData(result);
            setGranted(result.rewards);
            window.dispatchEvent(new Event(SEASON_CLAIMED_EVENT));
            if (result.credits !== null) auth.setCredits(result.credits);
            // XP du compte gagnée dans le passe : le header relit le niveau
            if (result.rewards.some(r => r.xp > 0)) void auth.refresh();
            if (result.rewards.length > 0) {
                confetti();
                grantedRef.current?.scrollIntoView({behavior: "smooth", block: "nearest"});
            }
        } catch (err) {
            setError(err instanceof ApiError ? err.message : "La récompense n'a pas pu être récupérée.");
        } finally {
            setClaiming(null);
        }
    };

    if (!season) {
        return (
            <main className="bp-page">
                <WinterBackdrop/>
                <section className="bp-empty"><h1>Passe de saison</h1><p>Pas de saison en cours : la prochaine commence bientôt.</p></section>
            </main>
        );
    }

    if (!auth.isLoggedIn) {
        return (
            <main className="bp-page">
                <WinterBackdrop/>
                <section className="bp-empty">
                    <small className="bp-kicker">Passe de saison</small>
                    <h1>Saison {season.name}</h1>
                    <p>100 niveaux de récompenses, des crédits aux objets d'hiver. Connecte-toi pour suivre ton passe.</p>
                    <Link to="/login" className="bp-button">Se connecter</Link>
                </section>
            </main>
        );
    }

    if (error) return <main className="bp-page"><WinterBackdrop/><p className="bp-error" role="alert">{error}</p></main>;
    if (!data) return <main className="bp-page"><WinterBackdrop/><Loader/></main>;

    const pass = data.season !== null ? data : {level: 1, xp: 0, claimed: [] as number[], bonusSpins: 0};
    const claimedSet = new Set(pass.claimed);
    const pending = pendingLevels(pass.level, pass.claimed);
    const badge = seasonBadge(pass.level, season)!;
    const inLevel = seasonXpInLevel(pass.xp);
    const done = pass.level >= SEASON_MAX_LEVEL;
    const left = daysLeft(season.end);
    const pages = SEASON_MAX_LEVEL / 10;
    const shownPage = page ?? Math.min(pages - 1, Math.floor(((pending[0] ?? pass.level) - 1) / 10));
    // vitrine : l'objet de la page affichée
    const featuredLevel = (shownPage + 1) * 10;
    const featured = seasonReward(season, featuredLevel)!;
    const featuredItem = featured.item!;
    const featuredRarity = seasonRarity(featuredLevel);
    const xpTo = (level: number) => Math.max(0, (level - 1) * SEASON_LEVEL_XP - pass.xp);
    const levelsDone = levels && levels.season !== null ? levels.slots.filter(s => s.done).length : null;

    const onTouchStart = (e: TouchEvent) => {
        const t = e.touches[0];
        touchStart.current = t && e.touches.length === 1 ? {x: t.clientX, y: t.clientY} : null;
    };
    const onTouchEnd = (e: TouchEvent) => {
        const start = touchStart.current, t = e.changedTouches[0];
        touchStart.current = null;
        if (!start || !t) return;
        const dx = t.clientX - start.x, dy = t.clientY - start.y;
        if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        setPage(Math.max(0, Math.min(pages - 1, shownPage + (dx < 0 ? 1 : -1))));
    };

    return (
        <main className="bp-page">
            <WinterBackdrop/>

            <header className="bp-hero">
                <div className="bp-hero-main">
                    <small className="bp-kicker"><FaSnowflake aria-hidden/> Passe de saison</small>
                    <h1>Saison {season.name}</h1>
                    <p className="bp-dates">
                        <span className="bp-dates-range">Du {formatDay(season.start)} au {formatDay(season.end)}</span>
                        <span className="bp-days">{left > 1 ? `${left} jours restants` : "Dernier jour"}</span>
                    </p>

                    <div className="bp-level">
                        <span className={`bp-level-badge ${badge.top ? "top" : ""}`} style={{"--plate": badge.bg, "--ink": badge.ink} as CSSProperties}>
                            <small>Niveau</small>{pass.level}
                        </span>
                        <div className="bp-level-bar">
                            <div className="bp-level-text">
                                <b>{done ? "Passe terminé !" : `Niveau ${pass.level + 1}`}</b>
                                {!done && <span>{fr(inLevel)} / {fr(SEASON_LEVEL_XP)} XP</span>}
                            </div>
                            <div className="bp-bar" role="progressbar" aria-label="XP du niveau de saison"
                                 aria-valuemin={0} aria-valuemax={SEASON_LEVEL_XP} aria-valuenow={inLevel}>
                                <span style={{width: `${(inLevel / SEASON_LEVEL_XP) * 100}%`}}/>
                            </div>
                            <small>
                                <span className={pass.bonusSpins > 0 ? "bp-wide" : ""}>Toute l'XP gagnée compte, dans tous les jeux.</span>
                                {pass.bonusSpins > 0 && <><span className="bp-wide"> · </span><Link to="/hasard">{pass.bonusSpins} tour{pass.bonusSpins > 1 ? "s" : ""} de roue à lancer</Link></>}
                            </small>
                        </div>
                    </div>
                </div>

                <aside className={`bp-featured ${featuredRarity}`}>
                    <span className="bp-featured-rarity">{RARITY_NAME[featuredRarity]} · niveau {featuredLevel}</span>
                    <div className="bp-featured-art"><ItemThumb id={featuredItem}/></div>
                    <b>{SEASON_ITEMS[featuredItem].name}</b>
                    <small>{KIND_INFO[SEASON_ITEMS[featuredItem].kind].what}</small>
                    {claimedSet.has(featuredLevel)
                        ? <Link to={KIND_INFO[SEASON_ITEMS[featuredItem].kind].shop} className="bp-button small">Utiliser</Link>
                        : featuredLevel <= pass.level
                            ? <button type="button" className="bp-button small glow" disabled={claiming !== null} onClick={() => void claim(featuredLevel)}>Récupérer</button>
                            : <span className="bp-featured-left">Encore {fr(xpTo(featuredLevel))} XP</span>}
                </aside>
            </header>

            {granted.length > 0 && (
                <section className="bp-granted" aria-live="polite" ref={grantedRef} key={granted.map(r => r.level).join(",")}>
                    <FaGift aria-hidden className="bp-granted-icon"/>
                    <div>
                        <b>
                            {granted.length > 1
                                ? `${granted.length} récompenses récupérées`
                                : `Récompense du niveau ${granted[0]!.level} récupérée`}
                        </b>
                        <p>{grantedSummary(granted).join(" · ")}</p>
                        <small>Un objet déjà à toi est remplacé par {fr(SEASON_ITEM_FALLBACK)} crédits ; les tickets vont à la loterie de la semaine.</small>
                    </div>
                </section>
            )}

            <section className="bp-track" aria-label="Récompenses du passe">
                <div className="bp-track-head">
                    <h2>Niveaux {shownPage * 10 + 1} à {shownPage * 10 + 10}</h2>
                    {pending.length > 0 && (
                        <button type="button" className="bp-claim-all" disabled={claiming !== null} onClick={() => void claim()}>
                            <FaGift aria-hidden/> {claiming === "all" ? "…" : pending.length > 1 ? `Tout récupérer (${pending.length})` : "Récupérer (1)"}
                        </button>
                    )}
                    <div className="bp-pages">
                        <button type="button" className="bp-page-arrow" aria-label="Page précédente"
                                disabled={shownPage === 0} onClick={() => setPage(shownPage - 1)}><FaChevronLeft/></button>
                        <div className="bp-page-dots" role="tablist" aria-label="Pages du passe">
                            {Array.from({length: pages}, (_, i) => {
                                const reachedPage = pass.level >= i * 10 + 1;
                                // une récompense de cette page attend d'être récupérée : un point qui brille
                                const waiting = pending.some(l => l > i * 10 && l <= i * 10 + 10);
                                return (
                                    <button key={i} type="button" role="tab" aria-selected={i === shownPage}
                                            className={`bp-page-dot ${seasonRarity((i + 1) * 10)} ${i === shownPage ? "active" : ""} ${reachedPage ? "reached" : ""} ${waiting ? "waiting" : ""}`}
                                            title={`Niveaux ${i * 10 + 1} à ${i * 10 + 10}`} onClick={() => setPage(i)}>
                                        {i * 10 + 10}
                                    </button>
                                );
                            })}
                        </div>
                        <button type="button" className="bp-page-arrow" aria-label="Page suivante"
                                disabled={shownPage === pages - 1} onClick={() => setPage(shownPage + 1)}><FaChevronRight/></button>
                    </div>
                </div>

                <ol className="bp-cards" key={shownPage} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
                    {Array.from({length: 10}, (_, i) => shownPage * 10 + i + 1).map(level => (
                        <TierCard key={level} level={level} current={pass.level} xpLeft={xpTo(level)} claimed={claimedSet.has(level)}
                                  busy={claiming === level || claiming === "all"} onClaim={l => void claim(l)}/>
                    ))}
                </ol>
                <div className="bp-rail" aria-hidden>
                    <span style={{width: `${Math.max(0, Math.min(1, (pass.level - shownPage * 10 - 1 + (done ? 1 : inLevel / SEASON_LEVEL_XP)) / 10)) * 100}%`}}/>
                </div>
                <p className="bp-track-note">
                    Clique sur une récompense atteinte pour la récupérer. Celles qui restent à la fin de la saison te sont
                    données le lendemain, le {formatDay(nextDay(season.end))}.
                </p>
            </section>

            <Link to={`${SEASON_PATH}/niveaux`} className="bp-levels">
                <FaMountain aria-hidden className="bp-levels-icon"/>
                <span className="bp-levels-text">
                    <b>Niveaux d'hiver</b>
                    <span>
                        {SEASON_LEVEL_COUNT} niveaux à travers tous les jeux, 10 mondes et leurs boss.
                        <span className="bp-wide"> De l'XP pour le passe à chaque niveau réussi.</span>
                    </span>
                </span>
                {levelsDone !== null && <span className="bp-levels-count"><b>{levelsDone}</b> / {SEASON_LEVEL_COUNT}</span>}
                <FaChevronRight aria-hidden/>
            </Link>
        </main>
    );
}

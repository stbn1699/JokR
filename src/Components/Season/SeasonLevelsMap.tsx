/**
 * Niveaux d'hiver (/saison/niveaux, voir backend/src/utils/seasonLevels.ts) : 10 mondes de 20 niveaux, du plus doux
 * au plus retors, chacun sur son propre décor d'hiver (WinterBackdrop). Chaque monde a un niveau de chacun des 19 jeux puis un boss,
 * à faire dans l'ordre : chaque niveau s'ouvre quand le précédent est réussi, ceux d'après restent cachés (un « ? »
 * sous la neige) ; battre le boss ouvre le monde suivant.
 * - Onglets des 10 mondes ; on arrive sur le monde en cours (ou celui du niveau qu'on vient de jouer)
 * - Les 20 niveaux du monde sont tous à l'écran, sur un chemin qui serpente et se recalcule selon la place
 *   (winterPath.ts) ; sur un petit écran, la page défile
 * - Un jeu dont on n'a pas fini le tutoriel propose d'aller l'apprendre (mode Niveaux) avant de jouer
 */

import "./SeasonLevelsMap.scss";
import {type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useState} from "react";
import {Link, useLocation, useNavigate} from "react-router-dom";
import {FaCheck, FaChevronLeft, FaChevronRight, FaCrown, FaGraduationCap, FaLock, FaMountain} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import {ApiError} from "../../api/api.ts";
import {SEASON_PATH, type SeasonLevels, type SeasonLevelSlot, seasonService} from "../../Services/season.service.ts";
import {DAILY_GAME_NAMES} from "../../Services/dailyGames.ts";
import {formatDuration} from "../../Services/format.ts";
import {currentSeason} from "../../Services/seasons.ts";
import {SEASON_LEVELS_PATH} from "../Levels/levelTarget.ts";
import {BOSS_CHEST_CREDITS, SEASON_LEVEL_COUNT, SEASON_WORLDS} from "../../../backend/src/utils/seasonLevels.ts";
import Loader from "../Loader/Loader.tsx";
import WinterBackdrop from "./WinterBackdrop.tsx";
import {type PathLayout, smoothPath, winterPath} from "./winterPath.ts";

// Noms des mondes de l'hiver, du plus doux au plus rude
const WORLD_NAMES = ["Premiers flocons", "Forêt enneigée", "Lac gelé", "Col venteux", "Banquise", "Grotte de glace",
    "Blizzard", "Glacier", "Aurores", "Sommet gelé"];

// Le chemin occupe la hauteur d'écran sous les onglets, moins une marge en bas (px), sans descendre sous MIN
const BOTTOM_MARGIN = 40;
const MIN_TRAIL_HEIGHT = 320;

// Mesure la zone du chemin (largeur de son conteneur, hauteur restante de l'écran) et la suit au redimensionnement
function useTrailSize() {
    // la zone, posée par sa ref (elle n'existe qu'une fois le joueur connecté)
    const [node, setNode] = useState<HTMLElement | null>(null);
    const [size, setSize] = useState<{ width: number; height: number } | null>(null);
    useLayoutEffect(() => {
        if (!node) return;
        const measure = () => {
            // haut de la zone dans la page (pas dans l'écran : le résultat ne change pas en faisant défiler)
            const top = node.getBoundingClientRect().top + window.scrollY;
            const next = {width: node.clientWidth, height: Math.max(MIN_TRAIL_HEIGHT, Math.round(window.innerHeight - top - BOTTOM_MARGIN))};
            setSize(prev => prev && prev.width === next.width && prev.height === next.height ? prev : next);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        window.addEventListener("resize", measure);
        return () => {
            observer.disconnect();
            window.removeEventListener("resize", measure);
        };
    }, [node]);
    return {ref: setNode, size};
}

// Un niveau sur le chemin : icône du jeu, état (réussi, à jouer, verrouillé), et l'accès au tutoriel
function TrailNode({slot, x, y, cell, learn, admin}: {
    slot: SeasonLevelSlot; x: number; y: number; cell: number; learn: boolean; admin: boolean;
}) {
    const navigate = useNavigate();
    const size = Math.round(cell * (slot.boss ? 0.62 : 0.5));
    const style = {left: x, top: y, "--node": `${size}px`} as CSSProperties;
    // niveau caché : pas encore ouvert, on ne sait pas quel jeu c'est
    if (!slot.game) {
        return (
            <div className={`wt-node hidden ${slot.boss ? "boss" : ""}`} style={style}>
                <span className="wt-mystery" title={slot.boss ? "Le boss du monde : réussis d'abord les 19 niveaux" : "Réussis d'abord le niveau précédent"}
                      aria-label={`${slot.boss ? "Boss" : `Niveau ${slot.index}`}, caché`}>
                    ?
                    {slot.boss && <span className="wt-crown"><FaCrown aria-hidden/></span>}
                </span>
                <span className="wt-label">{slot.boss ? "Boss" : `Niveau ${slot.index}`}</span>
            </div>
        );
    }
    const name = DAILY_GAME_NAMES[slot.game] ?? slot.game;
    const open = slot.playable || admin;
    const state = slot.done ? "done" : open ? "open" : "locked";
    return (
        <div className={`wt-node ${state} ${slot.boss ? "boss" : ""}`} style={style}>
            <button type="button" disabled={!open}
                    title={open ? undefined : "Réussis d'abord le niveau précédent"}
                    aria-label={`${slot.boss ? "Boss, " : `Niveau ${slot.index}, `}${name}${slot.done ? ", réussi" : open ? ", à jouer" : ", verrouillé"}`}
                    onClick={() => navigate(`${SEASON_LEVELS_PATH}/${slot.slot}`)}>
                <img src={`/gameIcons/${slot.game}.svg`} alt=""/>
                {slot.done && <span className="wt-badge done"><FaCheck aria-hidden/></span>}
                {!open && <span className="wt-badge lock"><FaLock aria-hidden/></span>}
                {slot.boss && <span className="wt-crown"><FaCrown aria-hidden/></span>}
            </button>
            <span className="wt-label">
                {slot.boss ? `Boss · ${name}` : name}
                {slot.bestMs !== null && <small>{formatDuration(slot.bestMs)}</small>}
            </span>
            {learn && open && !slot.done && (
                <Link to={`/niveaux/${slot.game}`} className="wt-learn" title={`Apprendre à jouer : le tutoriel de ${name}`}>
                    <FaGraduationCap aria-hidden/> Tutoriel
                </Link>
            )}
        </div>
    );
}

// Le chemin d'un monde : la route (déjà parcourue en clair jusqu'au dernier niveau réussi d'affilée), puis les niveaux
function WorldTrail({slots, layout, learn, admin}: { slots: SeasonLevelSlot[]; layout: PathLayout; learn: Set<string>; admin: boolean }) {
    const d = smoothPath(layout.points);
    const firstTodo = slots.findIndex(s => !s.done);
    const doneRun = firstTodo === -1 ? slots.length : firstTodo;
    return (
        <div className="wt-trail" style={{height: layout.height}}>
            <svg width={layout.width} height={layout.height} aria-hidden>
                <path className="wt-road-edge" d={d}/>
                <path className="wt-road" d={d}/>
                <path className="wt-road-dash" d={d}/>
                {doneRun > 1 && <path className="wt-road-done" d={smoothPath(layout.points.slice(0, doneRun))}/>}
            </svg>
            {slots.map((slot, i) => (
                <TrailNode key={slot.slot} slot={slot} x={layout.points[i]!.x} y={layout.points[i]!.y} cell={layout.cell}
                           learn={slot.game !== null && learn.has(slot.game)} admin={admin}/>
            ))}
        </div>
    );
}

export default function SeasonLevelsMap() {
    const auth = useAuth();
    const season = currentSeason();
    const location = useLocation();
    const [data, setData] = useState<SeasonLevels | null>(null);
    const [error, setError] = useState<string | null>(null);
    // monde affiché (null : le monde en cours, ou celui du niveau qu'on vient de jouer)
    const [chosen, setChosen] = useState<number | null>(null);
    const {ref, size} = useTrailSize();

    useEffect(() => {
        if (!auth.isLoggedIn) return;
        const controller = new AbortController();
        seasonService.levels(controller.signal).then(setData).catch(err => {
            if (!controller.signal.aborted) setError(err instanceof ApiError ? err.message : "Les niveaux d'hiver n'ont pas pu être chargés.");
        });
        return () => controller.abort();
    }, [auth.isLoggedIn]);

    // world : le décor du monde affiché (sans monde, le décor d'hiver du passe)
    const shell = (content: ReactNode, world?: number) => <main className="wt-page"><WinterBackdrop world={world}/>{content}</main>;

    if (!season || data?.season === null) {
        return shell(<section className="wt-empty"><h1>Niveaux d'hiver</h1><p>Pas de saison en cours.</p></section>);
    }
    if (!auth.isLoggedIn) {
        return shell(
            <section className="wt-empty">
                <h1>Niveaux d'{season.name.toLowerCase()}</h1>
                <p>{SEASON_LEVEL_COUNT} niveaux à travers tous les jeux, du plus doux au plus retors. Connecte-toi pour jouer.</p>
                <Link to="/login" className="wt-button">Se connecter</Link>
            </section>,
        );
    }
    if (error) return shell(<p className="wt-error" role="alert">{error}</p>);

    const done = data ? data.slots.filter(s => s.done).length : 0;
    // monde en cours : le dernier ouvert ; en revenant d'une partie, celui de ce niveau
    const current = data ? Math.max(...data.worlds.filter(w => w.open).map(w => w.world)) : 1;
    const from = (location.state as { from?: number } | null)?.from;
    const fromWorld = from && data ? data.slots.find(s => s.slot === from)?.world : undefined;
    const world = chosen ?? fromWorld ?? current;
    const info = data?.worlds.find(w => w.world === world);
    const slots = data ? data.slots.filter(s => s.world === world).sort((a, b) => a.index - b.index) : [];
    const boss = slots.find(s => s.boss);
    const layout = size && slots.length ? winterPath(slots.length, size.width, size.height, world) : null;

    return shell(
        <>
            <header className="wt-head">
                <div className="wt-head-title">
                    <small className="wt-kicker"><Link to={SEASON_PATH}>Passe de saison</Link> · Saison {season.name}</small>
                    <h1>Niveaux d'{season.name.toLowerCase()}</h1>
                    {/* sur téléphone, seulement tant qu'aucun niveau n'est réussi */}
                    <p className={done > 0 ? "seen" : ""}>
                        Un niveau de chaque jeu par monde, à faire dans l'ordre : chaque réussite dévoile le suivant. Au bout, le
                        boss rapporte double, plus un coffre de {BOSS_CHEST_CREDITS} crédits, et ouvre le monde suivant.
                    </p>
                </div>
                <div className="wt-count">
                    <span><b>{done}</b> / {SEASON_LEVEL_COUNT}</span>
                    <div className="wt-bar"><span style={{width: `${(done / SEASON_LEVEL_COUNT) * 100}%`}}/></div>
                    <small className={done >= SEASON_LEVEL_COUNT ? "won" : ""}>
                        <FaMountain aria-hidden/> {done >= SEASON_LEVEL_COUNT ? "Badge de saison gagné : il brille sur ton profil !" : `Les ${SEASON_LEVEL_COUNT} niveaux : un badge doré sur ton profil`}
                    </small>
                </div>
            </header>

            <nav className="wt-worlds" aria-label="Mondes">
                <button type="button" className="wt-arrow" aria-label="Monde précédent" disabled={world <= 1} onClick={() => setChosen(world - 1)}>
                    <FaChevronLeft/>
                </button>
                <ol>
                    {Array.from({length: SEASON_WORLDS}, (_, i) => {
                        const w = data?.worlds[i];
                        const cleared = data?.slots.some(s => s.world === i + 1 && s.boss && s.done);
                        return (
                            <li key={i}>
                                <button type="button" aria-current={i + 1 === world ? "true" : undefined}
                                        className={`wt-world-tab world-${i + 1} ${i + 1 === world ? "active" : ""} ${w?.open ? "" : "locked"} ${cleared ? "cleared" : ""}`}
                                        title={WORLD_NAMES[i]} onClick={() => setChosen(i + 1)}>
                                    {cleared ? <FaCrown aria-hidden/> : !w?.open ? <FaLock aria-hidden/> : null}
                                    {i + 1}
                                </button>
                            </li>
                        );
                    })}
                </ol>
                <button type="button" className="wt-arrow" aria-label="Monde suivant" disabled={world >= SEASON_WORLDS} onClick={() => setChosen(world + 1)}>
                    <FaChevronRight/>
                </button>
                <div className="wt-world-info">
                    <b>Monde {world} · {WORLD_NAMES[world - 1]}</b>
                    <small>
                        {!info ? "…" : !info.open ? <><FaLock aria-hidden/> Bats le boss du monde {world - 1} pour l'ouvrir</>
                            : boss?.done ? <><FaCrown aria-hidden/> Boss battu · {info.done} / 19</>
                                : info.done >= 19 ? "19 / 19 · le boss t'attend !"
                                    : `${info.done} / 19 · boss dans ${19 - info.done} niveau${19 - info.done > 1 ? "x" : ""}`}
                    </small>
                </div>
            </nav>

            <section className={`wt-map world-${world} ${info?.open === false ? "locked" : ""}`} ref={ref} aria-label={`Monde ${world}`}>
                {!data || !layout
                    ? <Loader label="Chargement des niveaux…"/>
                    : <WorldTrail key={world} slots={slots} layout={layout} learn={new Set(data.learn)} admin={auth.adminMode}/>}
            </section>
        </>,
        world,
    );
}

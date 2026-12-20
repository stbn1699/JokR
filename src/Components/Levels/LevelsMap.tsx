/**
 * Carte des niveaux d'un puzzle (/niveaux/:gameCode), façon jeu d'aventure : un chemin sinueux qui descend, avec un
 * rond par niveau, découpé en mondes de WORLD niveaux (flèches pour passer de l'un à l'autre ; un monde s'ouvre
 * quand le précédent est fini, tous en mode admin ; on arrive sur le monde du niveau à jouer). Chaque monde a son
 * nom, son décor et ses couleurs (worlds.ts, WorldBackdrop) : la plaine, la forêt, la rivière…
 * Niveaux réussis en or partout (avec le meilleur temps), le prochain à jouer qui pulse à la couleur du monde, les
 * suivants verrouillés dans la matière du monde. Les premiers forment le tutoriel (chapeau de diplômé). En haut :
 * progression et accès à la partie libre (grille aléatoire) ; quand cet encart sort de l'écran, une version compacte
 * (jeu, réussites, monde) reste fixée en haut, sous le header s'il est affiché. À l'ouverture d'un monde, le niveau
 * à jouer est centré à l'écran s'il est dans ce monde (sinon on part du haut du chemin). Joueur connecté :
 * progression du serveur ; invité : celle de ce navigateur.
 */

import "./LevelsMap.scss";
import {type CSSProperties, useEffect, useMemo, useRef, useState} from "react";
import {Link, Navigate, useLocation, useNavigate, useParams} from "react-router-dom";
import {FaArrowDown, FaCheck, FaChevronLeft, FaChevronRight, FaDice, FaGraduationCap, FaLock, FaStar} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import {formatDuration} from "../../Services/format.ts";
import {guestDone, LEVEL_GAMES, type LevelsOverview, levelsService} from "../../Services/levels.service.ts";
import {DAILY_GAME_NAMES} from "../../Services/dailyGames.ts";
import Loader from "../Loader/Loader.tsx";
import {scrollWithoutHidingHeader} from "../Header/useHideOnScroll.ts";
import WorldBackdrop from "./WorldBackdrop.tsx";
import WorldUnlockPopup from "./WorldUnlockPopup.tsx";
import {levelInWorld, levelName, type World, worldAt, WORLD_SIZE} from "./worlds.ts";

// Géométrie du chemin (unités du SVG : 400 de large, STEP entre deux niveaux)
const WIDTH = 400;
const STEP = 150;
const TOP = 140;
const AMPLITUDE = 120;
// l'encart compact apparaît quand le bas de l'encart du haut remonte au-dessus de cette hauteur (px)
const PINNED_FROM = 90;
const xOf = (i: number) => WIDTH / 2 + AMPLITUDE * Math.sin(i * 1.15);
const yOf = (i: number) => TOP + i * STEP;

// Monde d'arrivée sur la carte d'un jeu, gardé dans ce navigateur
const worldKey = (code: string) => `jokr.levels.world.${code}`;
function rememberedWorld(code: string): number {
    try {
        return Math.max(0, Number(localStorage.getItem(worldKey(code))) || 0);
    } catch {
        return 0;
    }
}

// Dernier monde ouvert déjà fêté pour un jeu (WorldUnlockPopup), gardé dans ce navigateur
const celebratedKey = (code: string) => `jokr.levels.celebrated.${code}`;
function celebratedWorld(code: string): number {
    try {
        return Math.max(0, Number(localStorage.getItem(celebratedKey(code))) || 0);
    } catch {
        return 0;
    }
}

// Couleurs d'un monde, en variables CSS (ronds, route, encart)
const worldVars = (w: World) => ({
    "--w-accent": w.accent, "--w-ink": w.ink, "--w-road": w.road, "--w-stone": w.stone,
}) as CSSProperties;

// Courbe douce qui passe par les points (Catmull-Rom → Bézier)
function smoothPath(points: [number, number][]): string {
    if (points.length === 0) return "";
    let d = `M${points[0]![0]} ${points[0]![1]}`;
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i - 1] ?? points[i]!, p1 = points[i]!, p2 = points[i + 1]!, p3 = points[i + 2] ?? p2;
        const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
        const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
        d += ` C${c1[0]!.toFixed(1)} ${c1[1]!.toFixed(1)} ${c2[0]!.toFixed(1)} ${c2[1]!.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d;
}

// Taille d'un niveau sous son rond : lettres des jeux de mots, zones du Coloria, pions du Mastermind, sinon la grille
const sizeLabel = (code: string, size: number) =>
    code === "DEVIMOT" || code === "ECHELLE" ? `${size} lettres` : code === "COLORIA" ? `${size} zones` : code === "MASTERMIND" ? `${size} pions` : `${size}×${size}`;

export default function LevelsMap() {
    const {gameCode = ""} = useParams<{ gameCode: string }>();
    const code = gameCode.toUpperCase();
    const {isLoggedIn, adminMode} = useAuth();
    const navigate = useNavigate();
    const [overview, setOverview] = useState<LevelsOverview | null>(null);
    const [error, setError] = useState<string | null>(null);
    const headRef = useRef<HTMLElement>(null);
    // encart du haut sorti de l'écran : sa version compacte reste fixée en haut
    const [pinned, setPinned] = useState(false);
    useEffect(() => {
        // dès que l'encart passe sous la place de sa version compacte (environ 90 px)
        const onScroll = () => setPinned((headRef.current?.getBoundingClientRect().bottom ?? PINNED_FROM) < PINNED_FROM);
        onScroll();
        window.addEventListener("scroll", onScroll, {passive: true});
        return () => window.removeEventListener("scroll", onScroll);
    }, []);
    // monde affiché (null : celui du niveau à jouer)
    const [chosenWorld, setChosenWorld] = useState<number | null>(null);

    useEffect(() => {
        if (!LEVEL_GAMES.has(code)) return;
        const controller = new AbortController();
        levelsService.overview(code, controller.signal).then(setOverview)
            .catch((err: Error) => {
                if (err.name !== "AbortError") setError("Impossible de charger les niveaux.");
            });
        return () => controller.abort();
    }, [code, isLoggedIn]);

    // Invité : progression gardée dans ce navigateur
    const levels = useMemo(() => {
        if (!overview) return [];
        const local = isLoggedIn ? new Set<number>() : new Set(guestDone(code));
        return overview.levels.map(l => ({...l, done: l.done || local.has(l.level)}));
    }, [overview, isLoggedIn, code]);

    const doneCount = levels.filter(l => l.done).length;
    const current = levels.find((l, i) => !l.done && (i === 0 || levels[i - 1]!.done))?.level ?? null;

    const worlds = Math.max(1, Math.ceil(levels.length / WORLD_SIZE));
    // monde d'arrivée : celui du niveau à jouer ; pendant le chargement, le dernier vu pour ce jeu (sinon on
    // afficherait un instant le décor d'un autre monde avant le bon)
    const arrivalWorld = overview ? Math.max(0, Math.floor(((current ?? levels.length) - 1) / WORLD_SIZE)) : null;
    useEffect(() => {
        if (arrivalWorld === null) return;
        try {
            localStorage.setItem(worldKey(code), String(arrivalWorld));
        } catch {
            // stockage indisponible (navigation privée…) : on repartira de la Plaine au prochain chargement
        }
    }, [code, arrivalWorld]);

    // Fête du nouveau monde : le dernier niveau d'un monde vient d'être réussi (arrivée depuis sa popup de victoire,
    // ou progression qui le montre), et ce monde n'a pas encore été fêté sur ce navigateur. Mode admin : rien n'est
    // enregistré, la fête vient seulement de la popup de victoire, à chaque fois.
    const location = useLocation();
    const openedFromVictory = (location.state as { worldOpened?: number } | null)?.worldOpened ?? 0;
    // monde fêté sur cette page (en plus de celui gardé dans le navigateur, relu à chaque rendu)
    const [closedWorld, setClosedWorld] = useState(0);
    let opened = 0;
    for (let w = 1; w * WORLD_SIZE < levels.length; w++) {
        if (levels[w * WORLD_SIZE - 1]?.done) opened = w;
    }
    const target = !overview ? 0 : adminMode ? openedFromVictory : Math.max(opened, openedFromVictory);
    const celebrate = target > 0 && target > closedWorld && (adminMode || target > celebratedWorld(code)) ? target : null;
    // pendant la fête, la carte montre déjà le nouveau monde
    const world = celebrate ?? chosenWorld ?? arrivalWorld ?? rememberedWorld(code);
    const endCelebration = () => {
        if (celebrate !== null && !adminMode) {
            try {
                localStorage.setItem(celebratedKey(code), String(celebrate));
            } catch {
                // stockage indisponible : la fête pourra revenir, sans gravité
            }
        }
        setClosedWorld(celebrate ?? 0);
        setChosenWorld(celebrate);
        // un rechargement de la page ne la relance pas
        navigate(location.pathname, {replace: true, state: null});
    };

    // Ouverture d'un monde : le niveau à jouer au milieu de l'écran s'il est dans ce monde, sinon le haut du
    // chemin. Une seule fois par monde affiché (pas à chaque rendu) ; sans animation à l'arrivée sur la page.
    const currentRef = useRef<HTMLDivElement>(null);
    const scrolledFor = useRef<string | null>(null);
    useEffect(() => {
        if (!overview) return;
        const key = `${code}:${world}`;
        if (scrolledFor.current === key) return;
        const firstTime = scrolledFor.current === null;
        scrolledFor.current = key;
        const behavior: ScrollBehavior = firstTime ? "instant" : "smooth";
        const node = currentRef.current;
        // défilement du code, pas du joueur : le header reste affiché
        if (node) scrollWithoutHidingHeader(() => node.scrollIntoView({block: "center", behavior}));
        else if (!firstTime) scrollWithoutHidingHeader(() => window.scrollTo({top: 0, behavior}));
    }, [overview, code, world]);

    if (!LEVEL_GAMES.has(code)) return <Navigate to={`/playgame/${code}`} replace/>;

    const name = DAILY_GAME_NAMES[code] ?? code;
    const tutorial = overview?.tutorial ?? 0;
    const count = levels.length;
    // niveaux de ce monde, et un rond de plus à la fin (monde suivant, ou « bientôt d'autres niveaux »)
    const first = world * WORLD_SIZE;
    const shown = levels.slice(first, first + WORLD_SIZE);
    const lastWorld = world >= worlds - 1;
    const points = Array.from({length: shown.length + 1}, (_, i) => [xOf(i), yOf(i)] as [number, number]);
    const height = yOf(shown.length) + TOP;
    const reachedHere = shown.filter(l => l.done).length;
    const reached = Math.min(shown.length - (lastWorld ? 1 : 0), reachedHere);
    // monde suivant ouvert une fois le dernier niveau de celui-ci réussi (mode admin : toujours)
    const theme = worldAt(world);
    const nextWorldOpen = !lastWorld && (adminMode || (levels[first + WORLD_SIZE - 1]?.done ?? false));
    // en changeant de monde, le défilement suit (effet plus haut)
    const goWorld = (w: number) => setChosenWorld(w);
    const progress = (
        <div className="levels-progress" aria-hidden>
            <span style={{width: count ? `${(doneCount / count) * 100}%` : 0}}/>
        </div>
    );
    const worldNav = worlds > 1 && (
        <nav className="levels-worlds" aria-label="Mondes">
            <button type="button" disabled={world === 0} aria-label="Monde précédent" onClick={() => goWorld(world - 1)}>
                <FaChevronLeft aria-hidden/>
            </button>
            <span>
                <span className="levels-world-title"><strong>Monde {world + 1}</strong> · {theme.name}</span>
                <small>{Math.min(count, first + WORLD_SIZE) - first} niveaux</small>
            </span>
            <button type="button" disabled={!nextWorldOpen} aria-label="Monde suivant" onClick={() => goWorld(world + 1)}>
                <FaChevronRight aria-hidden/>
            </button>
        </nav>
    );

    return (
        <main className="levels-map" style={worldVars(theme)}>
            <WorldBackdrop world={theme}/>
            <header className="levels-head" ref={headRef}>
                <Link to="/" className="levels-back"><FaChevronLeft aria-hidden/> Puzzles</Link>
                <div className="levels-title">
                    <img src={`/gameIcons/${code}.svg`} alt="" aria-hidden/>
                    <div>
                        <h1>{name}</h1>
                        <p>Niveaux · {doneCount} / {count || "…"} réussis</p>
                    </div>
                </div>
                {progress}
                <button type="button" className="levels-free" onClick={() => navigate(`/playgame/${code}`)}>
                    <FaDice aria-hidden/> Grille aléatoire
                </button>
                {worldNav}
                {adminMode && (
                    <p className="levels-guest">Mode admin : tous les niveaux sont ouverts, mais aucune réussite n'est enregistrée.</p>
                )}
                {!isLoggedIn && (
                    <p className="levels-guest">
                        <Link to="/login">Connecte-toi</Link> pour garder ta progression partout et gagner de l'XP à chaque niveau.
                    </p>
                )}
            </header>

            {/* version compacte, fixée en haut tant que l'encart est hors de l'écran */}
            <div className={`levels-pinned ${pinned ? "shown" : ""}`} aria-hidden={!pinned} inert={!pinned}>
                <div className="levels-pinned-row">
                    <img src={`/gameIcons/${code}.svg`} alt="" aria-hidden/>
                    <div className="levels-pinned-title">
                        <strong>{name}</strong>
                        <span>{doneCount} / {count || "…"} réussis</span>
                    </div>
                    {worldNav}
                </div>
                {progress}
            </div>

            {celebrate !== null && <WorldUnlockPopup world={celebrate} count={count} onClose={endCelebration}/>}

            {error ? <p className="levels-error" role="alert">{error}</p>
                : !overview ? <Loader label="Chargement des niveaux…"/>
                    : (
                        <div className="levels-trail" style={{"--h": `${height}px`} as CSSProperties}>
                            <svg viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none" aria-hidden>
                                <path className="levels-road-edge" d={smoothPath(points)}/>
                                <path className="levels-road" d={smoothPath(points)}/>
                                <path className="levels-road-dash" d={smoothPath(points)}/>
                                {reached > 0 && <path className="levels-road-done" d={smoothPath(points.slice(0, reached + 1))}/>}
                            </svg>

                            {world > 0 && (
                                <span className="levels-chapter" style={{top: `${yOf(0) - 118}px`}}>
                                    Monde {world + 1} · {theme.name}
                                </span>
                            )}
                            {world === 0 && tutorial > 0 && (
                                <span className="levels-chapter" style={{top: `${yOf(0) - 118}px`}}>
                                    <FaGraduationCap aria-hidden/> Tutoriel
                                </span>
                            )}
                            {world === 0 && tutorial > 0 && tutorial < count && (
                                <span className="levels-chapter" style={{top: `${yOf(tutorial - 1) + 72}px`}}>
                                    <FaStar aria-hidden/> Niveaux
                                </span>
                            )}

                            {shown.map((l, i) => {
                                // mode admin : tout est ouvert
                                const unlocked = adminMode || l.done || l.level === current;
                                const state = l.done ? "done" : l.level === current ? "current" : unlocked ? "open" : "locked";
                                return (
                                    <div key={l.level} className={`levels-node ${state}`}
                                         ref={state === "current" ? currentRef : undefined}
                                         style={{left: `${(xOf(i) / WIDTH) * 100}%`, top: `${yOf(i)}px`}}>
                                        <button type="button" disabled={!unlocked}
                                                aria-label={`${levelName(l.level)}${l.done ? ", réussi" : unlocked ? ", à jouer" : ", verrouillé"}`}
                                                onClick={() => navigate(`/niveaux/${code}/${l.level}`)}>
                                            {state === "locked" ? <FaLock aria-hidden/> : <span className="levels-num">{levelInWorld(l.level).number}</span>}
                                            {l.done && <span className="levels-check"><FaCheck aria-hidden/></span>}
                                            {l.level <= tutorial && <span className="levels-cap"><FaGraduationCap aria-hidden/></span>}
                                        </button>
                                        <span className="levels-label">
                                            {state === "current" ? "Jouer" : sizeLabel(code, l.size)}
                                            {l.bestMs !== null && <small>{formatDuration(l.bestMs)}</small>}
                                        </span>
                                    </div>
                                );
                            })}

                            {lastWorld ? (
                                <div className="levels-node soon" style={{left: `${(xOf(shown.length) / WIDTH) * 100}%`, top: `${yOf(shown.length)}px`}}>
                                    <span className="levels-soon">…</span>
                                    <span className="levels-label">Bientôt d'autres niveaux</span>
                                </div>
                            ) : (
                                <div className={`levels-node next-world ${nextWorldOpen ? "open" : ""}`}
                                     style={{...worldVars(worldAt(world + 1)), left: `${(xOf(shown.length) / WIDTH) * 100}%`, top: `${yOf(shown.length)}px`}}>
                                    <button type="button" disabled={!nextWorldOpen}
                                            aria-label={`Monde ${world + 2}${nextWorldOpen ? "" : ", verrouillé"}`}
                                            onClick={() => goWorld(world + 1)}>
                                        {nextWorldOpen ? <FaArrowDown aria-hidden/> : <FaLock aria-hidden/>}
                                    </button>
                                    <span className="levels-label">Monde {world + 2} · {worldAt(world + 1).name}</span>
                                </div>
                            )}
                        </div>
                    )}
        </main>
    );
}

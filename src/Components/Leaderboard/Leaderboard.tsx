/**
 * Page Classements, en deux familles d'onglets : les joueurs (XP globale, crédits, flamme) et les jeux (par jeu, défi
 * du jour, Quizz). Sous les onglets, une ligne dit comment le classement se fait, avec le filtre Amis à côté.
 * - Podium (médailles) des trois premiers, en bref (icône, pseudo, score), puis le classement complet
 *   en dessous (trois premiers compris, avec niveau et détails)
 * - Par jeu et défi du jour : même sélecteur de jeu (GameSelector : famille de jeux, puis jeux de cette famille) ; pour le défi, date choisie
 *   comme sur la page Daily (mois avec flèches, bandeau des jours)
 * L'onglet est dans l'adresse (?onglet=xp|credits|flamme|jeu|defi|quizz&jeu=<code du jeu en minuscules>
 * [&mois=AAAA-MM][&date=AAAA-MM-JJ]) pour pouvoir y renvoyer (ex. classement d'un défi passé).
 * Anciennes adresses (?onglet=sudoku...) : ouvrent l'onglet « Par jeu » sur ce jeu.
 * Un clic sur un joueur (icône ou pseudo) ouvre sa page (/joueur/:pseudo).
 * Les ami·e·s du joueur connecté sont mis en avant (ligne bleue, badge « Ami·e »).
 * Bouton « Amis » (joueur connecté, &amis=1 dans l'adresse) : seulement lui et ses amis, chacun avec
 * sa vraie place dans le classement complet (pas de limite aux 20 premiers).
 *
 * Écran étroit (téléphone) : tous les onglets visibles sur deux lignes, pas de podium (les trois premiers ont leur
 * médaille dans la liste), lignes à deux étages (le pseudo a toute la place, flamme et détails dessous). Le jeu et le
 * jour tiennent chacun sur une ligne et se choisissent dans une feuille (PhoneControls).
 */

import "./Leaderboard.scss";
import {Fragment, type ReactNode, useEffect, useMemo, useRef, useState} from "react";
import {Link, useSearchParams} from "react-router-dom";
import type {IconType} from "react-icons";
import {FaCalendarDay, FaChevronDown, FaChevronLeft, FaChevronRight, FaCoins, FaFire, FaMedal, FaPuzzlePiece, FaQuestionCircle, FaSnowflake, FaStar, FaUserFriends} from "react-icons/fa";
import {currentSeason} from "../../Services/seasons.ts";
import {DAILY_GAME_NAMES} from "../../Services/dailyGames.ts";
import {GAME_TYPE_ORDER, GAME_TYPES, gameType, type GameType} from "../../Services/gameTypes.ts";
import {useAuth} from "../../Context/authContext.ts";
import {type Leaderboard as Board, leaderboardService} from "../../Services/leaderboard.service.ts";
import {playerPath} from "../../Services/player.service.ts";
import {useFriends} from "../../Services/friends.service.ts";
import {dailyService} from "../../Services/daily.service.ts";
import {formatDuration} from "../../Services/format.ts";
import type {DailyLeaderboard} from "../../Models/daily.model.ts";
import MonthPicker from "../DailyHistory/MonthPicker.tsx";
import DayStrip from "../DailyHistory/DayStrip.tsx";
import {useDailyMonth} from "../DailyHistory/useDailyMonth.ts";
import {daysOfMonth, longDate, shiftMonth} from "../DailyHistory/calendar.ts";
import {useNarrowScreen} from "../../Services/useSmallScreen.ts";
import GameGrid from "../Sheet/GameGrid.tsx";
import Sheet from "../Sheet/Sheet.tsx";

import Loader from "../Loader/Loader.tsx";
import Avatar from "../Avatar/Avatar.tsx";
import {currentLevel, levelInWorld, levelName, worldAt} from "../Levels/worlds.ts";
import WorldBackdrop from "../Levels/WorldBackdrop.tsx";
import StreakFlame from "../Streak/StreakFlame.tsx";
// `short`, `hintShort` : textes sur téléphone ; `group` : joueurs ou jeux (séparés dans la barre) ; `hint` : comment on est classé
// La saison en cours ouvre les classements ; entre deux saisons, son onglet disparaît et c'est l'XP globale.
const SEASON = currentSeason();
const TABS: { id: string; label: string; short: string; group: "joueurs" | "jeux"; icon: IconType; hint: string; hintShort: string }[] = [
    ...SEASON ? [{id: "saison", label: `Saison ${SEASON.name}`, short: "Saison", group: "joueurs" as const, icon: FaSnowflake,
        hint: "XP gagnée pendant la saison, puis niveaux d'hiver réussis", hintShort: "XP de la saison"}] : [],
    {id: "xp", label: "XP globale", short: "XP", group: "joueurs", icon: FaStar, hint: "Niveau global, puis XP", hintShort: "Niveau global"},
    {id: "credits", label: "Crédits", short: "Crédits", group: "joueurs", icon: FaCoins, hint: "Crédits en poche", hintShort: "Crédits en poche"},
    {id: "flamme", label: "Flamme", short: "Flamme", group: "joueurs", icon: FaFire, hint: "Jours de suite avec au moins une partie", hintShort: "Jours de suite"},
    {id: "jeu", label: "Par jeu", short: "Jeux", group: "jeux", icon: FaPuzzlePiece, hint: "Niveaux réussis, puis victoires", hintShort: "Niveaux réussis"},
    {id: "defi", label: "Défi du jour", short: "Défi", group: "jeux", icon: FaCalendarDay, hint: "Meilleur temps sur la grille du jour", hintShort: "Meilleur temps"},
    {id: "quizz", label: "Quizz", short: "Quizz", group: "jeux", icon: FaQuestionCircle, hint: "Points cumulés, solo et duels", hintShort: "Points cumulés"},
];
type Tab = "saison" | "xp" | "credits" | "flamme" | "jeu" | "defi" | "quizz";

// Jeux du sélecteur (onglets « Par jeu » et « Défi du jour ») : tous les jeux du défi, rangés par famille
type GameId = string;
const GAME_FAMILIES: { type: GameType; games: { id: GameId; code: string; label: string }[] }[] = GAME_TYPE_ORDER
    .map(type => ({
        type,
        games: Object.entries(DAILY_GAME_NAMES)
            .filter(([code]) => gameType(code) === type)
            .map(([code, label]) => ({id: code.toLowerCase(), code, label})),
    }))
    .filter(family => family.games.length > 0);
const GAMES = GAME_FAMILIES.flatMap(f => f.games);

const isGameId = (v: string | null): v is GameId => GAMES.some(g => g.id === v);

// Dernier jeu choisi dans chaque famille (le temps de la visite), repris quand on revient sur la famille
const lastByFamily = new Map<GameType, GameId>();

/**
 * Sélecteur de jeu, le même pour « Par jeu » et « Défi du jour » (orange pour le défi, comme le Daily) :
 * la famille (Chiffres, Grille, Mots), puis les jeux de cette famille avec leur icône.
 * Changer de famille reprend le dernier jeu choisi dans cette famille (sinon son premier jeu).
 */
function GameSelector({selected, onSelect, daily = false}: { selected: GameId; onSelect: (id: GameId) => void; daily?: boolean }) {
    const family = gameType(selected.toUpperCase());
    const games = GAME_FAMILIES.find(f => f.type === family)?.games ?? [];
    return (
        <div className={`game-picker ${daily ? "daily" : ""}`}>
            <div className="game-families" role="radiogroup" aria-label="Famille de jeux">
                {GAME_FAMILIES.map(f => {
                    const {label, icon: Icon} = GAME_TYPES[f.type];
                    return (
                        <button key={f.type} type="button" role="radio" aria-checked={family === f.type}
                                className={family === f.type ? "selected" : ""}
                                onClick={() => {
                                    if (family === f.type) return;
                                    lastByFamily.set(family, selected);
                                    onSelect(lastByFamily.get(f.type) ?? f.games[0]!.id);
                                }}>
                            <Icon aria-hidden/> {label}
                        </button>
                    );
                })}
            </div>
            <div className="leaderboard-subtabs" role="radiogroup" aria-label="Jeu">
                {games.map(g => (
                    <button key={g.id} type="button" role="radio" aria-checked={selected === g.id}
                            className={selected === g.id ? "selected" : ""} onClick={() => onSelect(g.id)}>
                        <img src={`/gameIcons/${g.code}.svg`} alt="" aria-hidden/>
                        {g.label}
                    </button>
                ))}
            </div>
        </div>
    );
}
const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
const ordinal = (rank: number) => <>{rank}<sup>{rank === 1 ? "er" : "e"}</sup></>;

// Une ligne de classement, prête à afficher (XP, jeu ou défi)
// userLevel : niveau global du joueur (contour de son icône) ; seasonLevel : niveau de saison (pastille)
// Classement d'un jeu : niveau à faire (« Monde 2 - Niveau 1 » une fois le 50 réussi) ; count : niveaux du jeu
// short (téléphone) : « M2 · N1 », le pseudo garde la place
const reached = (levels: number, count: number | undefined, short = false) => {
    if (!count) return short ? "—" : "Aucun niveau";
    const level = currentLevel(levels, count);
    if (!short) return levelName(level);
    const {world, number} = levelInWorld(level);
    return `M${world} · N${number}`;
};
// Monde de ce niveau (à partir de 0), pour le décor derrière la ligne
const reachedWorld = (levels: number, count: number | undefined) =>
    count ? levelInWorld(currentLevel(levels, count)).world - 1 : undefined;

// world : classement d'un jeu, monde du niveau à faire (à partir de 0), dont le décor passe derrière la ligne
// streak : flamme à côté du pseudo (pas sur l'onglet Flamme, où elle est déjà le score)
type Row = { rank: number; username: string; avatar: string; userLevel: number; seasonLevel: number | null; streak?: number; main: ReactNode; detail?: ReactNode; world?: number };

/**
 * Décor du monde derrière une ligne du classement d'un jeu, un peu comme un fond de profil Discord : invisible côté
 * pseudo, il apparaît vers « Monde 2 - Niveau 6 ». Léger et immobile ; au survol de la ligne, opaque et animé.
 */
function RowWorld({index}: { index: number }) {
    const world = worldAt(index);
    return (
        <span className="leaderboard-world" aria-hidden>
            <WorldBackdrop world={world} framed/>
        </span>
    );
}

/**
 * Téléphone : le jeu (et le jour, pour le défi) en une ligne chacun ; on touche la ligne pour choisir dans une feuille.
 * Les flèches passent au défi précédent ou suivant, d'un mois à l'autre aussi.
 */
function PhoneControls({game, onGame, date}: {
    game: GameId;
    onGame: (id: GameId) => void;
    // défi du jour : le jour affiché, et le choix du mois et du jour (contenu de la feuille)
    date?: { label: string; note?: string; picker: ReactNode; previous?: () => void; next?: () => void };
}) {
    const [sheet, setSheet] = useState<"jeu" | "jour" | null>(null);
    const current = GAMES.find(g => g.id === game)!;
    const close = () => setSheet(null);
    return (
        <div className="leaderboard-phone-controls">
            <button type="button" className="phone-control" aria-haspopup="dialog" onClick={() => setSheet("jeu")}>
                <img src={`/gameIcons/${current.code}.svg`} alt=""/>
                <strong>{current.label}</strong>
                <span className="phone-control-more">Changer <FaChevronDown aria-hidden/></span>
            </button>
            {date && (
                <div className="phone-control-day">
                    <button type="button" aria-label="Défi précédent" disabled={!date.previous} onClick={date.previous}><FaChevronLeft aria-hidden/></button>
                    <button type="button" className="phone-control" aria-haspopup="dialog" onClick={() => setSheet("jour")}>
                        <strong>{date.label}</strong>
                        {date.note && <small>{date.note}</small>}
                    </button>
                    <button type="button" aria-label="Défi suivant" disabled={!date.next} onClick={date.next}><FaChevronRight aria-hidden/></button>
                </div>
            )}
            {sheet === "jeu" && (
                <Sheet label="Choisir un jeu" title="Choisir un jeu" onClose={close}>
                    <GameGrid games={GAMES.map(g => ({code: g.code, name: g.label}))} selected={current.code} onSelect={code => {
                        onGame(code.toLowerCase());
                        close();
                    }}/>
                </Sheet>
            )}
            {sheet === "jour" && date && <Sheet label="Choisir un jour" title="Choisir un jour" onClose={close}>{date.picker}</Sheet>}
        </div>
    );
}

export default function Leaderboard() {
    const narrow = useNarrowScreen();
    const {username, userId} = useAuth();
    const {friends} = useFriends(userId);
    const friendNames = useMemo(() => new Set(friends.map(f => f.username)), [friends]);
    const [params, setParams] = useSearchParams();
    // Filtre « Amis » (joueur connecté seulement)
    const friendsOnly = userId !== null && params.get("amis") === "1";
    const tabParam = params.get("onglet");
    // ancienne adresse : ?onglet=sudoku (un onglet par jeu) → « Par jeu » sur ce jeu
    const legacyGame = isGameId(tabParam) ? tabParam : null;
    const tab: Tab = legacyGame ? "jeu" : TABS.some(t => t.id === tabParam) ? tabParam as Tab : TABS[0]!.id as Tab;
    const tabInfo = TABS.find(t => t.id === tab)!;
    const jeuParam = params.get("jeu");
    const game: GameId = legacyGame ?? (isGameId(jeuParam) ? jeuParam : "sudoku");

    // ---------- Défi du jour : mois et jour choisis
    const dateParam = DATE_KEY.test(params.get("date") ?? "") ? params.get("date")! : undefined;
    const monthParam = params.get("mois");
    const requestedMonth = monthParam && MONTH_KEY.test(monthParam) ? monthParam : dateParam?.slice(0, 7);
    const {data: month, dayTick} = useDailyMonth(requestedMonth, tab === "defi");
    const days = useMemo(() => (month ? daysOfMonth(month.month) : []), [month]);
    const available = useMemo(() => new Set(month?.days.map(d => d.date) ?? []), [month]);
    // Point vert : jours où le joueur a réussi le défi de ce jeu
    const completed = useMemo(() => new Set(month?.days
        .filter(d => d.games.some(g => g.code.toLowerCase() === game && g.result))
        .map(d => d.date) ?? []), [month, game]);
    // Point doré : jours où le joueur a réussi tous les défis
    const allDone = useMemo(() => new Set(month?.days
        .filter(d => d.games.length > 0 && d.games.every(g => g.result))
        .map(d => d.date) ?? []), [month]);
    const selectedDate = useMemo(() => {
        if (!month) return null;
        if (dateParam && available.has(dateParam)) return dateParam;
        if (available.has(month.today)) return month.today;
        return month.days[0]?.date ?? null;
    }, [month, dateParam, available]);

    // Téléphone : les onglets peuvent dépasser, on fait défiler jusqu'à celui qui est choisi
    const tabsRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const bar = tabsRef.current;
        const selected = bar?.querySelector<HTMLElement>("button.selected");
        if (!bar || !selected || bar.scrollWidth <= bar.clientWidth) return;
        bar.scrollLeft = selected.offsetLeft - (bar.clientWidth - selected.clientWidth) / 2;
    }, [tab]);

    const [board, setBoard] = useState<Board | null>(null);
    const [daily, setDaily] = useState<DailyLeaderboard | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Défi : on attend de connaître le jour choisi
        if (tab === "defi" && !selectedDate) return;
        const controller = new AbortController();
        const request = tab === "defi"
            ? dailyService.leaderboard(game, controller.signal, selectedDate ?? undefined, friendsOnly).then(d => {
                setDaily(d);
                setBoard(null);
            })
            : (tab === "saison" ? leaderboardService.season(controller.signal, friendsOnly)
                : tab === "xp" ? leaderboardService.xp(controller.signal, friendsOnly)
                : tab === "credits" ? leaderboardService.credits(controller.signal, friendsOnly)
                    : tab === "flamme" ? leaderboardService.streak(controller.signal, friendsOnly)
                    : tab === "quizz" ? leaderboardService.quizz(controller.signal, friendsOnly)
                    : leaderboardService.game(game, controller.signal, friendsOnly))
                .then(b => {
                    setBoard(b);
                    setDaily(null);
                });
        request
            .then(() => setError(null))
            .catch((err: Error) => {
                if (err.name !== "AbortError") setError(err.message || "Impossible de charger le classement.");
            })
            // Requête annulée (onglet changé avant la réponse) : la suivante est en route, le chargement continue
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [tab, game, selectedDate, dayTick, friendsOnly]);

    // Change d'onglet / de jeu / de jour en gardant le filtre Amis
    const select = (next: Record<string, string>, amis = friendsOnly) => {
        setLoading(true);
        setParams(amis ? {...next, amis: "1"} : next, {replace: true});
    };
    const toggleFriends = () => {
        const current = Object.fromEntries([...params].filter(([key]) => key !== "amis"));
        select(current, !friendsOnly);
    };
    const dailyParams = (extra: Record<string, string> = {}) => ({
        onglet: "defi", jeu: game,
        ...(selectedDate ? {mois: selectedDate.slice(0, 7), date: selectedDate} : {}),
        ...extra,
    });

    const isMe = (name: string) => username !== null && name === username;
    // Classe de la ligne : moi, un ami, ou rien
    const rowClass = (name: string) => (isMe(name) ? "me" : friendNames.has(name) ? "friend" : "");
    const friendBadge = (name: string) => friendNames.has(name) && <span className="friend-badge">Ami·e</span>;

    // Lignes à afficher, quel que soit l'onglet (téléphone : un seul détail, il tient sous le pseudo)
    const rows: Row[] | null = board && tab === "saison"
        ? board.entries.map(e => ({
            rank: e.rank, username: e.username, avatar: e.avatar, userLevel: e.userLevel, seasonLevel: e.seasonLevel, streak: e.streak,
            main: <>Niveau {e.level}</>,
            detail: <>{e.xp.toLocaleString("fr-FR")} XP{!narrow && <> · {plural(e.levels ?? 0, "niveau d'hiver", "niveaux d'hiver")}</>}</>,
        }))
        : board && tab === "quizz"
        ? board.entries.map(e => ({
            rank: e.rank, username: e.username, avatar: e.avatar, userLevel: e.userLevel, seasonLevel: e.seasonLevel, streak: e.streak,
            main: <span className="leaderboard-points">{(e.points ?? 0).toLocaleString("fr-FR")} <small>pts</small></span>,
            detail: <>{plural(e.games ?? 0, "partie")}{!narrow && <> · {plural(e.duelsWon ?? 0, "duel gagné", "duels gagnés")}</>}</>,
        }))
        : board && tab === "flamme"
        ? board.entries.map(e => ({
            rank: e.rank, username: e.username, avatar: e.avatar, userLevel: e.userLevel, seasonLevel: e.seasonLevel,
            main: <StreakFlame days={e.streak}/>,
            detail: <>Record : {(e.streakBest ?? 0).toLocaleString("fr-FR")} j</>,
        }))
        : board && tab === "credits"
        ? board.entries.map(e => ({
            rank: e.rank, username: e.username, avatar: e.avatar, userLevel: e.userLevel, seasonLevel: e.seasonLevel, streak: e.streak,
            main: <span className="leaderboard-credits"><FaCoins aria-hidden/> {(e.credits ?? 0).toLocaleString("fr-FR")}</span>,
            detail: <>Niveau {e.level}</>,
        }))
        : board && tab === "jeu"
        ? board.entries.map(e => ({
            rank: e.rank, username: e.username, avatar: e.avatar, userLevel: e.userLevel, seasonLevel: e.seasonLevel, streak: e.streak,
            // Classé par niveaux réussis (mode Niveaux), puis par victoires
            main: <>{reached(e.levels ?? 0, board.levelCount, narrow)}</>,
            world: reachedWorld(e.levels ?? 0, board.levelCount),
        }))
        : board
        ? board.entries.map(e => ({
            rank: e.rank, username: e.username, avatar: e.avatar, userLevel: e.userLevel, seasonLevel: e.seasonLevel, streak: e.streak,
            // Classé par niveau puis par XP dans le niveau
            main: <>Niveau {e.level}</>,
            detail: <>{e.xp.toLocaleString("fr-FR")} XP</>,
        }))
        : daily
            ? daily.entries.map(e => ({rank: e.rank, username: e.username, avatar: e.avatar, userLevel: e.userLevel, seasonLevel: e.seasonLevel, streak: e.streak, main: formatDuration(e.durationMs)}))
            : null;
    const podium = rows?.slice(0, 3) ?? [];
    const me = board?.me && tab === "saison"
        ? <>Ta place : <strong>{ordinal(board.me.rank)}</strong> sur {board.me.total} · niveau de saison {board.me.level}</>
        : board?.me && tab === "quizz"
        ? <>Ta place : <strong>{ordinal(board.me.rank)}</strong> sur {board.me.total} · {(board.me.points ?? 0).toLocaleString("fr-FR")} points</>
        : board?.me && tab === "flamme"
        ? <>Ta place : <strong>{ordinal(board.me.rank)}</strong> sur {board.me.total} · {board.me.streak} jour{(board.me.streak ?? 0) > 1 ? "s" : ""} de suite</>
        : board?.me && tab === "credits"
        ? <>Ta place : <strong>{ordinal(board.me.rank)}</strong> sur {board.me.total} · {(board.me.credits ?? 0).toLocaleString("fr-FR")} crédit{(board.me.credits ?? 0) > 1 ? "s" : ""}</>
        : board?.me && tab === "jeu"
        ? <>Ta place : <strong>{ordinal(board.me.rank)}</strong> sur {board.me.total} · {reached(board.me.levels ?? 0, board.levelCount)}</>
        : board?.me
        ? <>Ta place : <strong>{ordinal(board.me.rank)}</strong> sur {board.me.total} · niveau {board.me.level}</>
        : daily?.me
            ? <>Ta place : <strong>{ordinal(daily.me.rank)}</strong> sur {daily.me.total} · {formatDuration(daily.me.durationMs)}</>
            : null;

    const dayPicker = month && (
        <>
            <MonthPicker month={month.month} firstMonth={month.firstMonth} currentMonth={month.currentMonth}
                         onChange={m => select({onglet: "defi", jeu: game, mois: m})}/>
            <DayStrip days={days} available={available} completed={completed} allDone={allDone} today={month.today}
                      selected={selectedDate}
                      onSelect={d => select({onglet: "defi", jeu: game, mois: d.slice(0, 7), date: d})}/>
        </>
    );
    // Téléphone : défi d'avant ou d'après, dans le mois, sinon le mois voisin
    const stepDay = (delta: 1 | -1) => {
        if (!month) return undefined;
        const dates = [...available].sort();
        const next = selectedDate ? dates[dates.indexOf(selectedDate) + delta] : undefined;
        if (next) return () => select({onglet: "defi", jeu: game, mois: next.slice(0, 7), date: next});
        const other = shiftMonth(month.month, delta);
        if (other < month.firstMonth || other > month.currentMonth) return undefined;
        // le dernier jour du mois d'avant est pris tout seul ; pour le mois d'après, on demande le premier
        return () => select({onglet: "defi", jeu: game, mois: other, ...(delta > 0 ? {date: `${other}-01`} : {})});
    };
    const previousDay = stepDay(-1), nextDay = stepDay(1);
    const meListed = rows?.some(r => isMe(r.username)) ?? false;

    return (
        <main className="leaderboard">
            <section className="leaderboard-card">
                <h1>Classements</h1>

                <div className="leaderboard-tabs" role="tablist" ref={tabsRef}>
                    {TABS.map((t, i) => (
                        <Fragment key={t.id}>
                            {/* séparation entre les classements des joueurs et ceux des jeux */}
                            {i > 0 && TABS[i - 1]!.group !== t.group && <span className="tabs-separator" aria-hidden/>}
                            <button type="button" role="tab" aria-selected={tab === t.id}
                                    className={`${tab === t.id ? "selected" : ""} ${t.id === "defi" ? "daily" : ""}`}
                                    onClick={() => select(t.id === "defi" ? dailyParams() : t.id === "jeu" ? {onglet: "jeu", jeu: game} : {onglet: t.id})}>
                                <t.icon className="tab-icon" aria-hidden/>
                                <span className="tab-long">{t.label}</span>
                                <span className="tab-short" aria-hidden>{t.short}</span>
                            </button>
                        </Fragment>
                    ))}
                </div>

                {/* Comment on est classé, et le filtre : tout le monde, ou seulement mes amis (et moi) */}
                <div className="leaderboard-toolbar">
                    <p className="leaderboard-hint">{narrow ? tabInfo.hintShort : tabInfo.hint}</p>
                    {userId && (
                        <div className="leaderboard-scope" role="radiogroup" aria-label="Joueurs affichés">
                            <button type="button" role="radio" aria-checked={!friendsOnly} className={!friendsOnly ? "selected" : ""}
                                    onClick={() => friendsOnly && toggleFriends()}>
                                {narrow ? "Tous" : "Tout le monde"}
                            </button>
                            <button type="button" role="radio" aria-checked={friendsOnly} className={friendsOnly ? "selected" : ""}
                                    onClick={() => !friendsOnly && toggleFriends()}>
                                <FaUserFriends aria-hidden/> Ami·e·s
                            </button>
                        </div>
                    )}
                </div>

                {narrow && tab === "jeu" && <PhoneControls game={game} onGame={id => select({onglet: "jeu", jeu: id})}/>}
                {narrow && tab === "defi" && (
                    <PhoneControls game={game} onGame={id => select(dailyParams({jeu: id}))} date={dayPicker ? {
                        label: selectedDate ? longDate(selectedDate) : "Pas de défi ce mois-ci",
                        ...(selectedDate === month?.today ? {note: "Aujourd'hui"} : {}),
                        picker: dayPicker,
                        ...(previousDay ? {previous: previousDay} : {}),
                        ...(nextDay ? {next: nextDay} : {}),
                    } : undefined}/>
                )}

                {!narrow && tab === "jeu" && (
                    <div className="leaderboard-controls">
                        <GameSelector selected={game} onSelect={id => select({onglet: "jeu", jeu: id})}/>
                    </div>
                )}

                {!narrow && tab === "defi" && (
                    <div className="leaderboard-controls">
                        <GameSelector daily selected={game} onSelect={id => select(dailyParams({jeu: id}))}/>
                        {month && (
                            <>
                                {dayPicker}
                                {selectedDate
                                    ? <p className="leaderboard-date">
                                        {longDate(selectedDate)}{selectedDate === month.today && " · aujourd'hui"}
                                    </p>
                                    : <p className="leaderboard-status">Pas de défi ce mois-ci.</p>}
                            </>
                        )}
                    </div>
                )}

                {error && <p className="leaderboard-error" role="alert">{error}</p>}
                {loading && !error && <Loader label="Chargement du classement…"/>}

                {!loading && !error && rows && rows.length === 0 && (
                    <p className="leaderboard-status">
                        {friendsOnly
                            ? daily ? "Ni toi ni tes ami·e·s n'avez réussi ce défi." : "Ni toi ni tes ami·e·s n'êtes encore classé·e·s ici."
                            : tab === "saison"
                            ? "Personne n'a encore gagné d'XP cette saison. À toi de jouer !"
                            : tab === "quizz"
                            ? "Personne n'a encore fini de partie de Quizz."
                            : tab === "flamme"
                            ? "Aucune flamme allumée. Joue (grille, quizz, mise…) pour lancer la tienne !"
                            : !daily
                            ? "Personne n'est encore classé."
                            : selectedDate === month?.today
                                ? "Personne n'a encore réussi ce défi. À toi de jouer !"
                                : "Personne n'a réussi ce défi ce jour-là."}
                    </p>
                )}

                {!narrow && !loading && !error && podium.length > 0 && (
                    <ol className="podium fade-in">
                        {/* Ordre d'affichage : 2e, 1er, 3e (le 1er au centre, plus haut) */}
                        {[podium[1], podium[0], podium[2]].map((row, i) => row && (
                            // place-N : marche du podium (1re, 2e, 3e de la liste affichée)
                            <li key={row.rank + row.username} className={`podium-place place-${podium.indexOf(row) + 1} ${rowClass(row.username)}`}
                                style={{order: i}}>
                                <FaMedal className="podium-medal" aria-label={`${row.rank}e place`}/>
                                <Link to={playerPath(row.username)} className="podium-player" title={`Voir le profil de ${row.username}`}>
                                    <Avatar seed={row.avatar} fallback={row.username} size={podium.indexOf(row) === 0 ? 4.6 : 3.8}
                                            level={row.userLevel} season={row.seasonLevel} showLevel className="podium-avatar"/>
                                    <span className="podium-name">{row.username} <StreakFlame days={row.streak}/></span>
                                    {friendBadge(row.username)}
                                </Link>
                                <span className="podium-main">{row.main}</span>
                                <span className="podium-step">{ordinal(row.rank)}</span>
                            </li>
                        ))}
                    </ol>
                )}

                {/* Téléphone : ta place avant la liste, si tu n'y es pas */}
                {narrow && !loading && !error && me && !meListed && <p className="leaderboard-me">{me}</p>}

                {/* Classement complet, trois premiers compris (le podium n'en montre que l'essentiel) */}
                {!loading && !error && rows && rows.length > 0 && (
                    <ol className="leaderboard-list fade-in">
                        {rows.map(row => (
                            <li key={row.rank + row.username} className={`${rowClass(row.username)} ${row.world !== undefined ? "has-world" : ""}`}>
                                {row.world !== undefined && <RowWorld index={row.world}/>}
                                {narrow && row.rank <= 3
                                    ? <FaMedal className={`leaderboard-rank medal-${row.rank}`} role="img" aria-label={row.rank === 1 ? "1er" : `${row.rank}e`}/>
                                    : <span className="leaderboard-rank">{ordinal(row.rank)}</span>}
                                <Link to={playerPath(row.username)} className="leaderboard-player" title={`Voir le profil de ${row.username}`}>
                                    {/* téléphone : pas de pastille du niveau de saison, à côté d'un score qui est souvent un autre niveau */}
                                    <Avatar seed={row.avatar} fallback={row.username} size={narrow ? 2.5 : 2.7}
                                            level={row.userLevel} season={row.seasonLevel} showLevel={!narrow} className="leaderboard-avatar"/>
                                    {narrow ? (
                                        <span className="leaderboard-who">
                                            <span className="leaderboard-name">{row.username}</span>
                                            <span className="leaderboard-sub">
                                                <StreakFlame days={row.streak}/>
                                                {friendBadge(row.username)}
                                                {row.detail && <span className="leaderboard-detail">{row.detail}</span>}
                                            </span>
                                        </span>
                                    ) : (
                                        <>
                                            <span className="leaderboard-name">{row.username}</span>
                                            <StreakFlame days={row.streak}/>
                                            {friendBadge(row.username)}
                                        </>
                                    )}
                                </Link>
                                {!narrow && row.detail && <span className="leaderboard-detail">{row.detail}</span>}
                                <span className="leaderboard-main">{row.main}</span>
                            </li>
                        ))}
                    </ol>
                )}

                {/* Place du joueur connecté, utile quand il n'est pas dans le haut du classement */}
                {!narrow && !loading && me && <p className="leaderboard-me">{me}</p>}
            </section>
        </main>
    );
}

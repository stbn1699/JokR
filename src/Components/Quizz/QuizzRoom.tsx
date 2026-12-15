import {sound, useCountdownTicks} from "../../Services/sound.ts";
import "./QuizzHub.scss";
import {type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState} from "react";
import {Link, useNavigate, useParams} from "react-router-dom";
import {FaArrowLeft, FaCheck, FaCrown, FaLink, FaPlay, FaPlus, FaSignOutAlt, FaTimes, FaUserPlus} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import {ApiError} from "../../api/api.ts";
import {quizzService, type RoomView} from "../../Services/quizz.service.ts";
import {useFriends} from "../../Services/friends.service.ts";
import {useLiveRoom} from "../Multi/useRoom.ts";
import Avatar from "../Avatar/Avatar.tsx";
import Loader from "../Loader/Loader.tsx";
import QuizzIcon from "./QuizzIcon.tsx";
import QuizzTopicPicker from "./QuizzTopicPicker.tsx";
import {useQuizzTopics} from "./useQuizzTopics.ts";
import type {QuizzTopic} from "./topics/index.ts";
import {ROOM_ROUNDS} from "../../../backend/src/utils/quizzRoom.ts";
import {QUESTION_MS} from "../../../backend/src/utils/quizzDuel.ts";

/**
 * Salon multi du Quizz (/quizz/salon/<code> ; règles : backend/src/utils/quizzRoom.ts).
 * On y entre en ouvrant le lien (joueur connecté), puis le salon est suivi en direct (attente longue, useLiveRoom).
 * - Hub : thèmes (l'admin les change, les autres proposent ; l'admin accepte ou refuse), nombre de questions,
 *   joueurs (victoires dans le salon), invitations d'amis, dernier classement, « Lancer la partie » (admin).
 * - Partie : le serveur donne le rythme (intro, lecture, réponses, révélation) ; l'heure de chaque étape est
 *   recalée sur celle du serveur (serverNow). Le header du site est caché.
 * - Fin : podium quelques secondes, puis retour au hub.
 */

const PODIUM_MS = 9_000;

export default function QuizzRoom() {
    const code = (useParams().code ?? "").toUpperCase();
    const {isLoggedIn} = useAuth();
    const [joined, setJoined] = useState<"pending" | "ok" | string>("pending");

    useEffect(() => {
        if (!isLoggedIn) return;
        let alive = true;
        quizzService.roomAction(code, "join")
            .then(() => alive && setJoined("ok"))
            .catch((err: Error) => alive && setJoined(err instanceof ApiError ? err.message : "Le serveur ne répond pas"));
        return () => {
            alive = false;
        };
    }, [code, isLoggedIn]);

    if (!isLoggedIn) {
        return <Closed title={`Salon ${code}`} text={<><Link to="/login">Connecte-toi</Link> pour rejoindre ce salon.</>}/>;
    }
    if (joined === "pending") return <Loader/>;
    if (joined !== "ok") return <Closed title="Salon introuvable" text={joined}/>;
    return <LiveRoom code={code}/>;
}

function Closed({title, text}: { title: string; text: ReactNode }) {
    return (
        <main className="qz-page">
            <Link to="/quizz/multi" className="qz-back"><FaArrowLeft aria-hidden/> Multi</Link>
            <div className="qz-narrow"><h1>{title}</h1><p className="qz-sub">{text}</p></div>
        </main>
    );
}

function LiveRoom({code}: { code: string }) {
    const {room, closed, offline} = useLiveRoom<RoomView>(code, quizzService.room);
    // décalage entre l'horloge du serveur et la nôtre, relevé à chaque version
    const offset = useRef(0);
    useEffect(() => {
        if (room) offset.current = room.serverNow - Date.now();
    }, [room]);
    const serverNow = useCallback(() => Date.now() + offset.current, []);

    // Podium : la partie que je viens de jouer ou de regarder (pas celle d'avant mon arrivée)
    const [seenGame, setSeenGame] = useState<number | null>(null);
    const [podium, setPodium] = useState(false);
    if (room && (seenGame === null || room.gameNo > seenGame)) {
        if (seenGame !== null && room.lastResult) setPodium(true);
        setSeenGame(room.gameNo);
    }
    useEffect(() => {
        if (!podium) return;
        const timer = window.setTimeout(() => setPodium(false), PODIUM_MS);
        return () => window.clearTimeout(timer);
    }, [podium]);

    const inGame = !!room && room.phase === "playing";
    useEffect(() => {
        if (!inGame && !podium) return;
        document.body.classList.add("quizz-playing");
        return () => document.body.classList.remove("quizz-playing");
    }, [inGame, podium]);

    if (closed) return <Closed title="Salon fermé" text={closed}/>;
    if (!room) return <Loader/>;
    if (!room.members.some(m => m.id === room.me)) return <Closed title="Tu n'es plus dans ce salon" text="L'admin t'a retiré du salon."/>;
    if (room.phase === "playing" && room.game) return <Game room={room} serverNow={serverNow} offline={offline}/>;
    if (podium && room.lastResult) return <Podium room={room} onClose={() => setPodium(false)}/>;
    return <Hub room={room} offline={offline}/>;
}

// ---------- Hub

function useTopicMap() {
    const topics = useQuizzTopics();
    return useMemo(() => new Map(topics.map(t => [t.id, t])), [topics]);
}

function ThemeChip({topic, id, onRemove, removeLabel}: { topic: QuizzTopic | undefined; id: string; onRemove?: () => void; removeLabel?: string }) {
    return (
        <span className="qz-chip" style={{"--c": topic?.color ?? "#64748b"} as CSSProperties}>
            {topic && <span className="qz-chip-icon"><QuizzIcon icon={topic.icon}/></span>}
            {topic?.name ?? id}
            {onRemove && <button type="button" onClick={onRemove} aria-label={removeLabel} title={removeLabel}><FaTimes aria-hidden/></button>}
        </span>
    );
}

function Hub({room, offline}: { room: RoomView; offline: boolean }) {
    const navigate = useNavigate();
    const auth = useAuth();
    const {friends} = useFriends(auth.userId);
    const topicMap = useTopicMap();
    const isAdmin = room.me === room.adminId;
    const [picking, setPicking] = useState<string[] | null>(null);
    const [inviting, setInviting] = useState(false);
    const [invited, setInvited] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    const [showAll, setShowAll] = useState(false);
    const nameOf = (id: string) => room.members.find(m => m.id === id)?.name ?? "?";

    const act = async (action: string, body?: unknown) => {
        setError(null);
        setBusy(true);
        try {
            await quizzService.roomAction(room.code, action, body);
            return true;
        } catch (err) {
            setError((err as Error).message);
            return false;
        } finally {
            setBusy(false);
        }
    };

    const copy = () => {
        const url = `${window.location.origin}/quizz/salon/${room.code}`;
        void navigator.clipboard?.writeText(url).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        }).catch(() => undefined);
    };

    // Choix des thèmes : l'admin coche librement ; un membre propose un ajout (un thème à la fois)
    if (picking) {
        const confirm = async () => {
            if (isAdmin) {
                if (await act("themes", {themes: picking})) setPicking(null);
                return;
            }
            const id = picking[0];
            if (id && await act("propose", {action: "add", topicId: id})) setPicking(null);
        };
        return (
            <main className="qz-page">
                <button type="button" className="qz-back" onClick={() => setPicking(null)}><FaArrowLeft aria-hidden/> Salon {room.code}</button>
                <QuizzTopicPicker
                    title={isAdmin ? "Thèmes du salon" : "Proposer un thème"}
                    intro={isAdmin ? "Coche les thèmes de la partie." : "L'admin du salon acceptera ou refusera ta proposition."}
                    hidden={isAdmin ? [] : room.themes}
                    selected={picking}
                    onToggle={t => setPicking(list => isAdmin
                        ? (list!.includes(t.id) ? list!.filter(x => x !== t.id) : [...list!, t.id])
                        : (list!.includes(t.id) ? [] : [t.id]))}>
                    <div className="qz-bar">
                        <span className="qz-bar-text"><strong>{isAdmin ? `${picking.length} thème${picking.length > 1 ? "s" : ""}`
                            : picking[0] ? topicMap.get(picking[0])?.name : "Aucun thème"}</strong>
                            {error && <small className="qz-error">{error}</small>}</span>
                        {isAdmin && <button type="button" className="qz-btn ghost"
                                            onClick={() => setPicking(picking.length === topicMap.size ? [] : [...topicMap.keys()])}>
                            {picking.length === topicMap.size ? "Aucun" : "Tout"}</button>}
                        <button type="button" className="qz-btn primary" disabled={busy || (!isAdmin && picking.length === 0)}
                                onClick={() => void confirm()}>{isAdmin ? "Valider" : "Proposer"}</button>
                    </div>
                </QuizzTopicPicker>
            </main>
        );
    }

    const removeTheme = (id: string) => isAdmin
        ? void act("themes", {themes: room.themes.filter(t => t !== id)})
        : void act("propose", {action: "remove", topicId: id});
    const THEMES_SHOWN = 14;
    const themes = showAll ? room.themes : room.themes.slice(0, THEMES_SHOWN);
    const notHere = friends.filter(f => !room.members.some(m => m.name === f.username));
    const result = room.lastResult;
    const starting = room.phase === "starting";

    return (
        <main className="qz-page">
            <Link to="/quizz/multi" className="qz-back"><FaArrowLeft aria-hidden/> Multi</Link>
            <div className="qz-room">
                <header className="qz-room-head">
                    <h1>Salon <span className="qz-code">{room.code}</span></h1>
                    <button type="button" className="qz-btn ghost small" onClick={copy}><FaLink aria-hidden/> {copied ? "Lien copié" : "Lien"}</button>
                    <button type="button" className="qz-btn ghost small" onClick={() => void act("leave").then(ok => ok && navigate("/quizz/multi"))}>
                        <FaSignOutAlt aria-hidden/> Quitter</button>
                </header>
                {offline && <p className="qz-error" role="status">Connexion perdue, nouvelle tentative…</p>}
                {error && <p className="qz-error" role="alert">{error}</p>}

                <div className="qz-room-grid">
                    <div className="qz-room-col">
                        <section className="qz-card">
                            <h2>Thèmes <small>{room.themes.length}</small></h2>
                            <div className="qz-chips">
                                {room.themes.length === 0 && <p className="qz-sub">{isAdmin ? "Choisis au moins un thème pour lancer la partie." : "L'admin n'a pas encore choisi de thème."}</p>}
                                {themes.map(id => <ThemeChip key={id} id={id} topic={topicMap.get(id)} onRemove={() => removeTheme(id)}
                                                             removeLabel={isAdmin ? "Enlever ce thème" : "Proposer de l'enlever"}/>)}
                                {room.themes.length > THEMES_SHOWN && <button type="button" className="qz-chip more" onClick={() => setShowAll(s => !s)}>
                                    {showAll ? "Moins" : `+ ${room.themes.length - THEMES_SHOWN}`}</button>}
                                <button type="button" className="qz-chip add" onClick={() => setPicking(isAdmin ? [...room.themes] : [])}>
                                    <FaPlus aria-hidden/> {isAdmin ? "Choisir" : "Proposer"}</button>
                            </div>
                            <div className="qz-rounds">
                                <span>Questions</span>
                                {ROOM_ROUNDS.map(n => (
                                    <button key={n} type="button" className={`qz-filter ${room.rounds === n ? "on" : ""}`}
                                            disabled={!isAdmin || busy} onClick={() => void act("rounds", {rounds: n})}>{n}</button>
                                ))}
                            </div>
                        </section>

                        {room.proposals.length > 0 && (
                            <section className="qz-card">
                                <h2>Propositions</h2>
                                <ul className="qz-proposals">
                                    {room.proposals.map(p => (
                                        <li key={p.id}>
                                            <span><b>{nameOf(p.by)}</b> propose d'{p.action === "add" ? "ajouter" : "enlever"} <b>{topicMap.get(p.topicId)?.name ?? p.topicId}</b></span>
                                            {isAdmin && <>
                                                <button type="button" className="qz-yes" disabled={busy} aria-label="Accepter"
                                                        onClick={() => void act(`proposals/${p.id}`, {accept: true})}><FaCheck aria-hidden/></button>
                                                <button type="button" className="qz-no" disabled={busy} aria-label="Refuser"
                                                        onClick={() => void act(`proposals/${p.id}`, {accept: false})}><FaTimes aria-hidden/></button>
                                            </>}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>

                    <div className="qz-room-col">
                        <section className="qz-card">
                            <h2>Joueurs <small>{room.members.length}</small></h2>
                            <ul className="qz-list">
                                {[...room.members].sort((a, b) => b.wins - a.wins).map(m => (
                                    <li key={m.id} className={m.online ? "" : "away"}>
                                        <Avatar seed={m.avatar} fallback={m.name} size={2.2} level={m.level}/>
                                        <span className="qz-list-main"><strong>{m.name}{m.id === room.me ? " (toi)" : ""}
                                            {m.id === room.adminId && <FaCrown className="qz-crown" title="Admin du salon"/>}</strong>
                                            {!m.online && <small>hors ligne</small>}</span>
                                        {m.wins > 0 && <span className="qz-wins" title="Victoires dans ce salon">{m.wins} 🏆</span>}
                                        {isAdmin && m.id !== room.me && <button type="button" className="qz-kick" aria-label={`Retirer ${m.name}`} title="Retirer du salon"
                                                                               onClick={() => void act("kick", {member: m.id})}><FaTimes aria-hidden/></button>}
                                    </li>
                                ))}
                            </ul>
                            <button type="button" className="qz-link-btn" onClick={() => setInviting(o => !o)}><FaUserPlus aria-hidden/> Inviter des ami·e·s</button>
                            {inviting && (notHere.length === 0
                                ? <p className="qz-sub">{friends.length === 0 ? <>Pas encore d'ami·e·s : <Link to="/profile?onglet=amis">ajoutes-en</Link>, ou partage le lien du salon.</>
                                    : "Tous tes ami·e·s sont déjà là."}</p>
                                : <ul className="qz-list compact">
                                    {notHere.map(f => (
                                        <li key={f.username}>
                                            <Avatar seed={f.avatar} fallback={f.username} size={1.8} level={f.level}/>
                                            <span className="qz-list-main"><strong>{f.username}</strong></span>
                                            <button type="button" className="qz-btn ghost small" disabled={invited.includes(f.username)}
                                                    onClick={() => void act("invite", {friend: f.username}).then(ok => ok && setInvited(l => [...l, f.username]))}>
                                                {invited.includes(f.username) ? "Invité·e" : "Inviter"}</button>
                                        </li>
                                    ))}
                                </ul>)}
                        </section>

                        {result && <p className="qz-last">Dernière partie : {result.ranking.slice(0, 4).map(r => `${r.name} ${r.score}`).join(" · ")}</p>}
                    </div>
                </div>

                <div className="qz-launch">
                    {isAdmin ? (
                        <button type="button" className="qz-btn primary wide" disabled={busy || starting || room.themes.length === 0}
                                onClick={() => void act("start")}><FaPlay aria-hidden/> {starting ? "Lancement…" : "Lancer la partie"}</button>
                    ) : <p className="qz-sub">{starting ? "La partie va commencer…" : `${nameOf(room.adminId)} lancera la partie.`}</p>}
                </div>
            </div>
        </main>
    );
}

// ---------- Partie

function Game({room, serverNow, offline}: { room: RoomView; serverNow: () => number; offline: boolean }) {
    const game = room.game!;
    const topicMap = useTopicMap();
    const [, tick] = useState(0);
    const [picked, setPicked] = useState<{ round: number; index: number } | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        const timer = window.setInterval(() => tick(n => n + 1), 100);
        return () => window.clearInterval(timer);
    }, []);

    const t = serverNow();
    const playing = game.mine !== undefined;
    const mine = game.mine ?? (picked?.round === game.round ? picked.index : null);
    const question = game.question;
    const theme = question ? topicMap.get(question.topic) : undefined;
    const players = room.members.filter(m => m.playing).sort((a, b) => (game.scores[b.id] ?? 0) - (game.scores[a.id] ?? 0));

    // Sons : tic-tac des dernières secondes, puis bonne ou mauvaise réponse à la révélation
    const answeringNow = game.stage === "answer";
    useCountdownTicks(answeringNow ? Math.max(0, game.stageEnd - t) : 0, answeringNow && playing);
    const revealedRound = game.stage === "reveal" ? game.round : null;
    useEffect(() => {
        if (revealedRound === null || !playing || !question) return;
        sound.game(mine === null ? "timeUp" : mine === question.correct ? "correct" : "wrong");
        // seulement à l'arrivée de la révélation
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [revealedRound]);

    const choose = (index: number) => {
        if (!playing || mine !== null || game.stage !== "answer") return;
        sound.game("select", index);
        setPicked({round: game.round, index});
        setError(null);
        quizzService.roomAction(room.code, "answer", {round: game.round, index, ms: Math.max(0, Math.round(serverNow() - game.stageStart))})
            .catch((err: Error) => setError(err.message));
    };

    const quit = <Link to="/quizz/multi" className="qz-quit" aria-label="Quitter la partie (tu restes dans le salon)"><FaTimes aria-hidden/></Link>;

    if (game.stage === "intro") {
        return (
            <main className="qz-play">
                {quit}
                <div className="qz-countdown">
                    <span className="qz-eyebrow">Salon {room.code} · {game.rounds} questions</span>
                    <b key={Math.ceil((game.stageEnd - t) / 1000)}>{Math.max(1, Math.ceil((game.stageEnd - t) / 1000))}</b>
                    <div className="qz-faces">{players.map(m => <Avatar key={m.id} seed={m.avatar} fallback={m.name} size={2.4} level={m.level}/>)}</div>
                    {!playing && <p className="qz-sub">Tu regardes cette partie : tu joueras la suivante.</p>}
                </div>
            </main>
        );
    }

    const answering = game.stage === "answer";
    const revealed = game.stage === "reveal";
    const left = answering ? Math.max(0, game.stageEnd - t) : revealed ? 0 : QUESTION_MS;
    const myPick = revealed ? game.picks?.[room.me] : null;
    return (
        <main className="qz-play" style={{"--c": theme?.color ?? "#818cf8"} as CSSProperties}>
            {quit}
            <div className="qz-play-inner">
                <div className="qz-round-head">
                    <span>Question {game.round + 1} / {game.rounds}{game.round === game.rounds - 1 ? " · points doublés" : ""}</span>
                    <span className={`qz-seconds ${answering && left < 3500 ? "hurry" : ""}`}>{answering ? Math.ceil(left / 1000) : ""}</span>
                </div>
                <div className="qz-progress" aria-hidden><i style={{width: `${(left / QUESTION_MS) * 100}%`}}/></div>
                {question && <div className="qz-question" key={game.round}>
                    {theme && <span className="qz-theme"><span className="qz-theme-icon"><QuizzIcon icon={theme.icon}/></span>{theme.name}</span>}
                    <h2>{question.question}</h2>
                    <div className={`qz-answers ${game.stage === "read" ? "reading" : ""}`}>
                        {(question.answers.length ? question.answers : ["", "", "", ""]).map((text, i) => {
                            const state = revealed ? (i === question.correct ? "correct" : mine === i ? "wrong" : "")
                                : mine === i ? "picked" : "";
                            const who = revealed ? players.filter(m => game.picks?.[m.id]?.index === i) : [];
                            return (
                                <button key={i} type="button" data-sound="off" className={`qz-answer ${state}`} disabled={!answering || !playing || mine !== null}
                                        onClick={() => choose(i)}>
                                    {text}
                                    {who.length > 0 && <span className="qz-who">{who.slice(0, 6).map(m =>
                                        <Avatar key={m.id} seed={m.avatar} fallback={m.name} size={1.4}/>)}</span>}
                                </button>
                            );
                        })}
                    </div>
                </div>}
                <p className="qz-status" role="status">
                    {error ?? (offline ? "Connexion perdue, nouvelle tentative…"
                        : revealed ? (myPick ? (myPick.points > 0 ? `+${myPick.points} points` : mine === null ? "Temps écoulé" : "Raté !") : "")
                            : !playing ? "Tu regardes : tu joueras la partie suivante."
                                : mine !== null ? "Réponse envoyée, on attend les autres…" : "")}
                </p>
                <ol className="qz-live">
                    {players.map(m => (
                        <li key={m.id} className={`${game.answered.includes(m.id) ? "done" : ""} ${m.id === room.me ? "me" : ""}`}>
                            <Avatar seed={m.avatar} fallback={m.name} size={1.6}/>
                            <span>{m.name}</span>
                            <b>{game.scores[m.id] ?? 0}</b>
                            {revealed && (game.picks?.[m.id]?.points ?? 0) > 0 && <em>+{game.picks![m.id]!.points}</em>}
                        </li>
                    ))}
                </ol>
            </div>
        </main>
    );
}

// ---------- Fin de partie

function Podium({room, onClose}: { room: RoomView; onClose: () => void }) {
    const result = room.lastResult!;
    const [first, second, third, ...rest] = result.ranking;
    const top = first?.score ?? 0;
    const winners = result.ranking.filter(r => r.score === top && top > 0);
    const title = winners.length === 0 ? "Partie terminée"
        : winners.some(w => w.id === room.me) ? (winners.length > 1 ? "Égalité en tête !" : "Tu gagnes !")
            : winners.length > 1 ? "Égalité en tête" : `${first!.name} gagne !`;
    const step = (r: typeof first, place: number) => r && (
        <div className={`qz-pod p${place}`}>
            <Avatar seed={r.avatar} fallback={r.name} size={place === 1 ? 3.4 : 2.6}/>
            <span>{r.name}</span>
            <b>{r.score}</b>
        </div>
    );
    return (
        <main className="qz-page">
            <div className="qz-end">
                <span className="qz-eyebrow">Salon {room.code}</span>
                <h1 className={winners.some(w => w.id === room.me) ? "win" : ""}>{title}</h1>
                <div className="qz-podium">{step(second, 2)}{step(first, 1)}{step(third, 3)}</div>
                {rest.length > 0 && <ol className="qz-rest" start={4}>{rest.map(r => <li key={r.id}><span>{r.name}</span><b>{r.score}</b></li>)}</ol>}
                <button type="button" className="qz-btn primary" onClick={onClose}>Retour au salon</button>
                <p className="qz-sub">Retour automatique dans quelques secondes…</p>
            </div>
        </main>
    );
}

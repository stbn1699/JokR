/**
 * Rubrique « Multijoueur » de la console d'administration.
 * - RoomsAdmin (/admin/multijoueur) : les salons ouverts (jeu, état, membres, activité, fermeture automatique des
 *   salons vides), mis à jour toutes les 5 s ; « Regarder » ouvre un salon, « Fermer » le ferme pour tout le monde.
 * - RoomAdmin (/admin/multijoueur/:code) : le salon en direct, partie comprise, sans en être membre : les joueurs ne
 *   voient pas l'administrateur (ni dans la liste, ni en ligne). Actions : nommer chef, exclure un membre (il ne peut
 *   plus revenir dans ce salon), ramener le salon au salon d'attente, fermer le salon.
 */

import "./Multi.scss";
import {useCallback, useEffect, useState} from "react";
import {Link, useNavigate, useParams} from "react-router-dom";
import {FaCrown, FaDoorOpen, FaEye, FaRobot, FaTimes, FaUserSlash} from "react-icons/fa";
import {type AdminRoomSummary, multiAdminService} from "../../Services/multi.service.ts";
import {playerPath} from "../../Services/player.service.ts";
import AdminPage from "../Admin/AdminPage.tsx";
import Loader from "../Loader/Loader.tsx";
import Avatar from "../Avatar/Avatar.tsx";
import {GameBoard} from "./GameBoard.tsx";
import {Players} from "./RoomPage.tsx";
import {useLiveRoom} from "./useRoom.ts";
import {multiGameName} from "./multiGames.ts";

const LIST_REFRESH_MS = 5000;
const GROUP = "Multijoueur";

// « à l'instant », « il y a 3 min », « il y a 2 h »
function ago(ms: number, now: number): string {
    const s = Math.max(0, Math.round((now - ms) / 1000));
    if (s < 45) return "à l'instant";
    const min = Math.round(s / 60);
    return min < 60 ? `il y a ${min} min` : `il y a ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

// « dans 12 min » (fermeture des salons vides)
function inMinutes(ms: number, now: number): string {
    const min = Math.max(0, Math.ceil((ms - now) / 60_000));
    return min <= 1 ? "dans moins d'une minute" : `dans ${min} min`;
}

// Heure actuelle, remise à jour régulièrement (durées affichées)
function useNow(every = 5000): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), every);
        return () => window.clearInterval(timer);
    }, [every]);
    return now;
}

const phaseLabel = (room: Pick<AdminRoomSummary, "phase" | "round">) =>
    room.phase === "playing" ? `En partie · manche ${room.round + 1}` : "Salon d'attente";

async function confirmClose(code: string): Promise<boolean> {
    if (!window.confirm(`Fermer le salon ${code} ? Les joueurs sont renvoyés à l'accueil du multijoueur.`)) return false;
    await multiAdminService.close(code);
    return true;
}

export function RoomsAdmin() {
    const [rooms, setRooms] = useState<AdminRoomSummary[] | null>(null);
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(false);
    const now = useNow();

    const load = useCallback(async (signal?: AbortSignal) => {
        setLoading(true);
        try {
            setRooms(await multiAdminService.list(signal));
            setError(false);
        } catch (err) {
            if (!(err instanceof DOMException)) setError(true);
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const first = window.setTimeout(() => void load(controller.signal), 0);
        const timer = window.setInterval(() => void load(controller.signal), LIST_REFRESH_MS);
        return () => {
            window.clearTimeout(first);
            window.clearInterval(timer);
            controller.abort();
        };
    }, [load]);

    const close = (code: string) => void confirmClose(code).then(done => {
        if (done) void load();
    }).catch(() => setError(true));

    const humans = rooms?.flatMap(r => r.members.filter(m => m.bot === null)) ?? [];
    const playing = rooms?.filter(r => r.phase === "playing").length ?? 0;

    return (
        <AdminPage group={GROUP} title="Salons" onRefresh={() => void load()} refreshing={loading}
                   description="Les salons ouverts, mis à jour toutes les 5 s. Un salon où plus personne n'est connecté se ferme tout seul au bout de 15 minutes."
                   meta={rooms && `${rooms.length} salon${rooms.length > 1 ? "s" : ""} · ${playing} en partie · ${humans.filter(m => m.online).length} joueur${humans.filter(m => m.online).length > 1 ? "s" : ""} connecté${humans.filter(m => m.online).length > 1 ? "s" : ""}`}>
            {error && <p className="stats-status stats-error" role="alert">Impossible de charger les salons.</p>}
            {!rooms && !error && <Loader label="Chargement des salons…"/>}
            {rooms && rooms.length === 0 && <p className="admin-empty">Aucun salon ouvert pour l'instant.</p>}
            {rooms && rooms.length > 0 && (
                <section className="stats-section">
                    <div className="stats-table-wrap">
                        <table className="stats-table multi-admin-table">
                            <thead>
                            <tr>
                                <th>Salon</th><th>Jeu</th><th>État</th><th>Membres</th><th>Ouvert</th><th>Activité</th>
                                <th>Fermeture auto</th><th/>
                            </tr>
                            </thead>
                            <tbody>
                            {rooms.map(room => (
                                <tr key={room.code}>
                                    <td><Link to={room.code} className="multi-admin-code">{room.code}</Link></td>
                                    <td>{multiGameName(room.game)}</td>
                                    <td>{phaseLabel(room)}</td>
                                    <td>
                                        <ul className="multi-admin-members">
                                            {room.members.map(m => (
                                                <li key={m.id} className={m.online ? "online" : "away"}
                                                    title={m.bot ? "Robot" : m.online ? "Connecté" : `Vu ${ago(m.lastSeen, now)}`}>
                                                    {m.bot ? <FaRobot aria-label="Robot"/> : <i className="multi-admin-dot" aria-hidden/>}
                                                    {m.name}
                                                    {m.id === room.hostId && <FaCrown className="multi-admin-host" aria-label="Chef"/>}
                                                </li>
                                            ))}
                                        </ul>
                                    </td>
                                    <td>{ago(room.createdAt, now)}</td>
                                    <td>{ago(room.updatedAt, now)}</td>
                                    <td>{room.emptyClosesAt === null ? "–" : <span className="multi-admin-closing">{inMinutes(room.emptyClosesAt, now)}</span>}</td>
                                    <td className="multi-admin-row-actions">
                                        <Link to={room.code} className="multi-btn small"><FaEye aria-hidden/> Regarder</Link>
                                        <button type="button" className="multi-btn small danger" onClick={() => close(room.code)}>
                                            <FaTimes aria-hidden/> Fermer
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
        </AdminPage>
    );
}

export function RoomAdmin() {
    const code = (useParams().code ?? "").toUpperCase();
    const navigate = useNavigate();
    const {room, closed, offline} = useLiveRoom(code, multiAdminService.room<{ turn?: number }>);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const now = useNow();

    const act = (action: () => Promise<unknown>) => {
        setBusy(true);
        setError(null);
        action()
            .catch(err => setError(err instanceof Error ? err.message : "Une erreur est survenue."))
            .finally(() => setBusy(false));
    };

    const back = <Link to=".." relative="path" className="multi-btn small">Tous les salons</Link>;

    if (closed) {
        return (
            <AdminPage group={GROUP} title={`Salon ${code}`}>
                <p className="admin-empty">{closed}</p>
                {back}
            </AdminPage>
        );
    }
    if (!room) return <AdminPage group={GROUP} title={`Salon ${code}`}><Loader label="Chargement du salon…"/></AdminPage>;

    const names = room.seats.map(id => room.members.find(m => m.id === id)?.name ?? "?");
    const turn = room.state?.turn;
    const close = () => act(() => confirmClose(code).then(done => done && navigate("..", {relative: "path"})));

    return (
        <AdminPage group={GROUP} title={`Salon ${room.code} · ${multiGameName(room.game)}`}
                   description="Tu regardes sans être vu : tu n'apparais pas dans le salon et les joueurs ne savent pas que tu es là."
                   meta={<>{phaseLabel(room)} · ouvert {ago(room.createdAt, now)}
                       {room.emptyClosesAt !== null && <> · <span className="multi-admin-closing">vide, fermeture {inMinutes(room.emptyClosesAt, now)}</span></>}
                       {offline && <> · <span className="multi-admin-closing">connexion perdue, on réessaie…</span></>}</>}
                   actions={<>
                       {room.phase === "playing" && (
                           <button type="button" disabled={busy} onClick={() => act(() => multiAdminService.toLobby(code))}>
                               <FaDoorOpen aria-hidden/> Arrêter la partie
                           </button>
                       )}
                       <button type="button" disabled={busy} onClick={close}><FaTimes aria-hidden/> Fermer le salon</button>
                   </>}>
            {back}
            {error && <p className="stats-status stats-error" role="alert">{error}</p>}

            <section className="stats-section">
                <h2>Membres</h2>
                <div className="stats-table-wrap">
                    <table className="stats-table multi-admin-table">
                        <thead>
                        <tr><th>Membre</th><th>Type</th><th>Rôle</th><th>Présence</th><th>Manches gagnées</th><th/></tr>
                        </thead>
                        <tbody>
                        {room.members.map(m => (
                            <tr key={m.id}>
                                <td>
                                    <span className="multi-admin-member">
                                        <Avatar seed={m.avatar} fallback={m.name} size={1.8}/>
                                        {m.account ? <Link to={playerPath(m.name)}>{m.name}</Link> : m.name}
                                        {m.id === room.hostId && <FaCrown className="multi-admin-host" aria-label="Chef"/>}
                                    </span>
                                </td>
                                <td>{m.bot ? "Robot" : m.account ? "Compte" : "Invité"}</td>
                                <td>{m.seat === null ? "Spectateur" : `Joueur ${m.seat + 1}`}{turn !== undefined && room.phase === "playing" && m.seat === turn ? " · à son tour" : ""}</td>
                                <td>{m.bot ? "–" : m.online ? "Connecté" : `Vu ${ago(m.lastSeen, now)}`}</td>
                                <td>{room.scores[m.id] ?? 0}</td>
                                <td className="multi-admin-row-actions">
                                    {m.bot === null && m.id !== room.hostId && (
                                        <button type="button" className="multi-btn small" disabled={busy}
                                                onClick={() => act(() => multiAdminService.makeHost(code, m.id))}>
                                            <FaCrown aria-hidden/> Nommer chef
                                        </button>
                                    )}
                                    <button type="button" className="multi-btn small danger" disabled={busy}
                                            onClick={() => window.confirm(`Exclure ${m.name} du salon ${code} ?${m.bot ? "" : " Ce joueur ne pourra plus y revenir."}`)
                                                && act(() => multiAdminService.kick(code, m.id))}>
                                        <FaUserSlash aria-hidden/> Exclure
                                    </button>
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="stats-section">
                <h2>{room.phase === "playing" ? "Partie en cours" : room.result ? "Dernière partie" : "Partie"}</h2>
                <div className={`multi-room multi-admin-board game-${room.game}`}>
                    {room.phase === "playing" && room.state ? (
                        <>
                            <Players room={room}/>
                            {turn !== undefined && <p className="morpion-status">Au tour de {names[turn] ?? "?"}</p>}
                            <GameBoard game={room.game} state={room.state} players={names}
                                       marks={room.seats.map(id => room.members.find(m => m.id === id)?.marks ?? null)}
                                       discs={room.seats.map(id => room.members.find(m => m.id === id)?.discs ?? null)}/>
                        </>
                    ) : room.result ? (
                        <>
                            <p className="multi-results-points">
                                {room.result.players.map(p => `${p.rank === 1 ? "🏆 " : ""}${p.name}${p.points === null ? "" : ` (${p.points} pts)`}`).join(" · ")}
                            </p>
                            <GameBoard game={room.result.game} state={room.result.state} small marks={[...room.result.players].sort((a, b) => a.seat - b.seat).map(p => p.marks)}
                                       discs={[...room.result.players].sort((a, b) => a.seat - b.seat).map(p => p.discs)}
                                       players={[...room.result.players].sort((a, b) => a.seat - b.seat).map(p => p.name)}/>
                        </>
                    ) : <p className="admin-empty">Pas encore de partie : les joueurs sont au salon d'attente.</p>}
                </div>
            </section>
        </AdminPage>
    );
}

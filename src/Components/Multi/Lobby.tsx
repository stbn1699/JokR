import {useState} from "react";
import {Link} from "react-router-dom";
import {FaCrown, FaExchangeAlt} from "react-icons/fa";
import {multiService, type RoomMember, type RoomView} from "../../Services/multi.service.ts";
import Avatar from "../Avatar/Avatar.tsx";
import {MULTI_GAMES} from "./multiGames.ts";

/**
 * Salon d'attente : les membres, le jeu choisi et le lancement.
 * - Joueurs : « n / places du jeu ». Plus de monde que de places : en haut les joueurs sélectionnés, en bas les
 *   spectateurs (ils regarderont la partie). Le chef échange un spectateur et un joueur : il choisit le spectateur
 *   (« Faire jouer »), puis le joueur qui lui laisse sa place.
 * - Le chef choisit le jeu dans la liste et lance la partie quand il y a assez de monde ; les autres voient son choix.
 */

export default function Lobby({room}: { room: RoomView }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // spectateur choisi par le chef, en attente du joueur à remplacer
    const [incoming, setIncoming] = useState<string | null>(null);
    const isHost = room.you === room.hostId;
    const host = room.members.find(m => m.id === room.hostId);
    const players = room.seats.map(id => room.members.find(m => m.id === id)).filter((m): m is RoomMember => !!m);
    const spectators = room.members.filter(m => !room.seats.includes(m.id));
    const missing = Math.max(0, room.minPlayers - room.members.length);
    // spectateur parti entre-temps : plus d'échange en cours
    const pending = incoming && spectators.some(m => m.id === incoming) ? incoming : null;

    const act = (action: Promise<void>) => {
        setBusy(true);
        setError(null);
        action.catch(err => setError(err instanceof Error ? err.message : "Une erreur est survenue."))
            .finally(() => setBusy(false));
    };

    const swapWith = (player: string) => {
        if (!pending) return;
        setIncoming(null);
        act(multiService.swap(room.code, player, pending));
    };

    const row = (m: RoomMember, action?: { label: string; title: string; onClick: () => void; active?: boolean }) => (
        <li key={m.id} className={action?.active ? "picked" : ""}>
            <Avatar seed={m.avatar} fallback={m.name} size={2.2}/>
            <span className="multi-player-name">
                <span>
                    {m.account ? <Link to={`/joueur/${encodeURIComponent(m.name)}`}>{m.name}</Link> : m.name}
                    {m.id === room.you && <small> (toi)</small>}
                </span>
                <small>
                    {m.id === room.hostId ? "chef du salon" : m.account ? "joueur" : "invité"}
                    {!m.online && <span className="multi-away"> · hors ligne</span>}
                </small>
            </span>
            {m.id === room.hostId && <FaCrown className="multi-crown" title="Chef du salon"/>}
            {action && (
                <button type="button" className={`multi-btn small ${action.active ? "primary" : ""}`} title={action.title}
                        disabled={busy} onClick={action.onClick}>
                    <FaExchangeAlt aria-hidden/> {action.label}
                </button>
            )}
        </li>
    );

    return (
        <div className="multi-lobby">
            <section className="multi-lobby-members" aria-label="Membres du salon">
                <h2>Joueurs <small className={room.members.length > room.capacity ? "over" : ""}>
                    {players.length} / {room.capacity}
                </small></h2>
                <ul>
                    {players.map(m => row(m, isHost && pending ? {
                        label: "Échanger", title: "Ce joueur laisse sa place et devient spectateur", onClick: () => swapWith(m.id),
                    } : undefined))}
                </ul>

                {spectators.length > 0 && (
                    <>
                        <h3>Spectateurs <small>({spectators.length})</small></h3>
                        <ul className="multi-spectators">
                            {spectators.map(m => row(m, isHost ? {
                                label: pending === m.id ? "Annuler" : "Faire jouer",
                                title: pending === m.id ? "Annuler l'échange" : "Choisis ensuite le joueur qui lui laisse sa place",
                                active: pending === m.id,
                                onClick: () => setIncoming(pending === m.id ? null : m.id),
                            } : undefined))}
                        </ul>
                        <p className="multi-lobby-hint">
                            {pending ? "Choisis le joueur qui laisse sa place." : "Les spectateurs regardent la partie."}
                        </p>
                    </>
                )}
                <p className="multi-lobby-hint">Invite tes ami·e·s avec le lien ou le code <strong>{room.code}</strong>.</p>
            </section>

            <section className="multi-lobby-games" aria-label="Jeu">
                <h2>{isHost ? "Choisis le jeu" : "Jeu choisi"}</h2>
                <div className="multi-game-list" role="radiogroup">
                    {MULTI_GAMES.map(g => {
                        const selected = g.code === room.game;
                        const gameCode = g.code;
                        const canPick = isHost && gameCode !== null && !selected && !busy;
                        return (
                            <button key={g.name} type="button" role="radio" aria-checked={selected}
                                    className={`multi-game-option ${selected ? "selected" : ""} ${gameCode ? "" : "soon"}`}
                                    disabled={!canPick && !selected}
                                    onClick={() => canPick && act(multiService.choose(room.code, gameCode))}>
                                <img src={g.icon} alt="" draggable={false} onError={e => e.currentTarget.style.visibility = "hidden"}/>
                                <span>
                                    <strong>{g.name}</strong>
                                    <small>{gameCode ? g.players : "bientôt"}</small>
                                </span>
                            </button>
                        );
                    })}
                </div>

                {isHost ? (
                    <>
                        <button type="button" className="multi-btn primary big" disabled={busy || missing > 0}
                                onClick={() => act(multiService.start(room.code))}>Lancer la partie</button>
                        {missing > 0 && (
                            <p className="multi-lobby-hint">
                                Encore {missing} joueur{missing > 1 ? "s" : ""} pour lancer.
                            </p>
                        )}
                    </>
                ) : (
                    <p className="multi-lobby-hint">En attente que {host?.name ?? "le chef"} lance la partie…</p>
                )}
                {error && <p className="multi-error" role="alert">{error}</p>}
            </section>
        </div>
    );
}

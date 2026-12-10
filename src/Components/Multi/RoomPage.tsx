import "./Multi.scss";
import {useEffect, useRef, useState} from "react";
import {Link, useNavigate, useParams} from "react-router-dom";
import {FaCheck, FaDoorOpen, FaLink, FaSignOutAlt} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import {multiService, type RoomGameCode, type RoomView} from "../../Services/multi.service.ts";
import Avatar from "../Avatar/Avatar.tsx";
import IdentityForm from "./IdentityForm.tsx";
import {useRoom} from "./useRoom.ts";
import DuelPlay from "./GameBoard.tsx";
import Lobby from "./Lobby.tsx";
import Results from "./Results.tsx";
import {multiGameName, OWN_HUD} from "./multiGames.ts";
import {useGameFocus} from "../../Services/gameFocus.ts";

/**
 * Salon multijoueur (/multijoueur/:code), la page qu'ouvre le lien partagé.
 * - Pas encore dans le salon : un joueur connecté y entre tout seul ; un invité donne son pseudo (ou se connecte).
 * - Dans le salon : le code et le lien à partager, puis le salon d'attente (membres, choix du jeu par le chef,
 *   lancement ; voir Lobby) ou la partie (joueurs, points, spectateurs et le jeu). En partie, le chef peut ramener
 *   tout le monde au salon d'attente (pour changer de jeu).
 * - Partie finie : l'écran de résultat (podium ou vainqueur) pour ceux qui étaient là, jusqu'à « Retour au salon » ;
 *   il disparaît aussi dès que le chef lance une nouvelle partie (on n'est plus au salon d'attente).
 */

export default function RoomPage() {
    const code = (useParams().code ?? "").toUpperCase();
    const navigate = useNavigate();
    const {isLoggedIn, username} = useAuth();
    const {room, closed, offline, refresh} = useRoom<{ turn: number }>(code);
    const [joinError, setJoinError] = useState<string | null>(null);
    const joining = useRef(false);
    // dernier résultat refermé (« Retour au salon »)
    const [seenResult, setSeenResult] = useState<number | null>(null);
    // manche qu'on a regardée en direct (le résultat de la manche n porte le numéro n + 1), et manche finie dont l'animation du dernier coup est terminée (billard) : en
    // attendant, la partie reste affichée au lieu de sauter tout de suite à l'écran de résultat
    const [playedRound, setPlayedRound] = useState<number | null>(null);
    const [settledRound, setSettledRound] = useState<number | null>(null);
    if (room && room.phase === "playing" && playedRound !== room.round) setPlayedRound(room.round);
    // Partie en cours (ou dernier coup qui s'anime encore) : le header du site est caché, « Quitter » reste dans la barre du salon
    const last = room?.phase === "lobby" ? room.result : null;
    const finishingRound = last !== null && OWN_HUD.includes(last.game) && playedRound !== null && playedRound + 1 === last.id && settledRound !== last.id;
    useGameFocus(room !== null && room.you !== null && !closed && (room.phase === "playing" || finishingRound));

    // Joueur connecté pas encore dans le salon : on l'y fait entrer avec son compte
    const autoJoin = isLoggedIn && username !== null && room !== null && room.you === null;
    useEffect(() => {
        if (!autoJoin || joining.current || joinError) return;
        joining.current = true;
        multiService.join(code)
            .then(refresh)
            .catch(err => setJoinError(err instanceof Error ? err.message : "Impossible d'entrer dans le salon."))
            .finally(() => joining.current = false);
    }, [autoJoin, code, refresh, joinError]);

    if (closed) {
        return (
            <main className="multi-room multi-center">
                <h1>Salon {code}</h1>
                <p>{closed}</p>
                <Link to="/multijoueur" className="multi-btn primary">Retour au multijoueur</Link>
            </main>
        );
    }
    if (!room) return <main className="multi-room multi-center"><p>Chargement du salon…</p></main>;

    if (room.you === null) {
        const host = room.members.find(m => m.id === room.hostId);
        return (
            <main className="multi-room multi-center">
                {joinError ? (
                    <>
                        <p className="multi-error" role="alert">{joinError}</p>
                        <Link to="/multijoueur" className="multi-btn">Retour au multijoueur</Link>
                    </>
                ) : isLoggedIn ? <p>Entrée dans le salon…</p> : (
                    <IdentityForm title={`Salon de ${host?.name ?? code} · ${multiGameName(room.game)}`} submitLabel="Rejoindre"
                                  onSubmit={name => multiService.join(code, name).then(refresh)}/>
                )}
            </main>
        );
    }

    const leave = () => {
        void multiService.leave(code).catch(() => undefined).finally(() => navigate("/multijoueur"));
    };

    const result = room.result;
    const finishing = room.phase === "lobby" && result !== null && OWN_HUD.includes(result.game) && playedRound !== null && playedRound + 1 === result.id && settledRound !== result.id;
    // la partie qui vient de finir reste affichée (mêmes éléments : la table n'est pas recréée), avec les places et le
    // plateau final du résultat
    const shown: RoomView<{ turn: number }> = finishing ? {
        ...room, game: result.game, seats: [...result.players].sort((x, y) => x.seat - y.seat).map(p => p.id), state: result.state as { turn: number },
    } : room;

    return (
        <main className={`multi-room game-${shown.game}`}>
            <RoomBar room={room} offline={offline} onLeave={leave}/>
            {!finishing && room.phase === "lobby" && room.result && room.result.audience.includes(room.you) && seenResult !== room.result.id ? (
                <Results result={room.result} you={room.you} onBack={() => setSeenResult(room.result!.id)}/>
            ) : !finishing && room.phase === "lobby" ? <Lobby room={room}/> : (
                <>
                    {!OWN_HUD.includes(shown.game) && <Players room={shown}/>}
                    <DuelPlay room={shown} onSettled={finishing ? () => setSettledRound(result.id) : undefined}/>
                </>
            )}
        </main>
    );
}

function RoomBar({room, offline, onLeave}: { room: RoomView; offline: boolean; onLeave: () => void }) {
    const [copied, setCopied] = useState(false);
    const copy = () => {
        const url = `${window.location.origin}/multijoueur/${room.code}`;
        navigator.clipboard?.writeText(url).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        }).catch(() => undefined);
    };
    return (
        <div className="multi-bar">
            <div className="multi-bar-title">
                <span>{room.phase === "lobby" ? "Salon" : multiGameName(room.game)}</span>
                <strong className="multi-code" title="Code du salon">{room.code}</strong>
            </div>
            {offline && <span className="multi-offline">Connexion perdue, on réessaie…</span>}
            <div className="multi-actions">
                <button type="button" className="multi-btn" onClick={copy}>
                    {copied ? <FaCheck aria-hidden/> : <FaLink aria-hidden/>} {copied ? "Lien copié" : "Copier le lien"}
                </button>
                {room.phase === "playing" && room.you === room.hostId && (
                    <button type="button" className="multi-btn" title="Revenir au salon d'attente (changer de jeu)"
                            onClick={() => void multiService.toLobby(room.code).catch(() => undefined)}>
                        <FaDoorOpen aria-hidden/> Salon
                    </button>
                )}
                <button type="button" className="multi-btn" onClick={onLeave}><FaSignOutAlt aria-hidden/> Quitter</button>
            </div>
        </div>
    );
}

// signes des places : croix puis rond (morpions), jeton jaune puis rouge (quatre en ligne)
// (les autres jeux : le numéro de la place)
const SEAT_LABELS: Partial<Record<RoomGameCode, string[]>> = {morpion: ["✕", "◯"], ultime: ["✕", "◯"], quatre: ["●", "●"]};

export function Players({room}: { room: RoomView }) {
    const seated = room.seats.map(id => room.members.find(m => m.id === id) ?? null);
    const watchers = room.members.filter(m => m.seat === null);
    return (
        <section className="multi-players" aria-label="Joueurs">
            {seated.map((m, seat) => (
                <div key={seat} className={`multi-player seat-${seat} ${m ? "" : "empty"}`}>
                    <span className="multi-seat" aria-label={!SEAT_LABELS[room.game] ? `Joueur ${seat + 1}` : room.game === "quatre" ? (seat === 0 ? "Jetons jaunes" : "Jetons rouges") : seat === 0 ? "Croix" : "Rond"}>{SEAT_LABELS[room.game]?.[seat] ?? seat + 1}</span>
                    {m ? (
                        <>
                            <Avatar seed={m.avatar} fallback={m.name} size={2.4}/>
                            <span className="multi-player-name">
                                {m.account ? <Link to={`/joueur/${encodeURIComponent(m.name)}`}>{m.name}</Link> : m.name}
                                {m.id === room.you && <small> (toi)</small>}
                                {m.bot ? <small className="multi-guest">robot</small> : !m.account && <small className="multi-guest">invité</small>}
                                {!m.online && <small className="multi-away">hors ligne</small>}
                            </span>
                            <strong className="multi-score" title="Manches gagnées">{room.scores[m.id] ?? 0}</strong>
                        </>
                    ) : <span className="multi-player-name">En attente d'un joueur…</span>}
                </div>
            ))}
            {room.draws > 0 && <p className="multi-draws">{room.draws} match{room.draws > 1 ? "s" : ""} nul{room.draws > 1 ? "s" : ""}</p>}
            {watchers.length > 0 && (
                <p className="multi-watchers">
                    Spectateurs : {watchers.map(w => w.name + (w.id === room.you ? " (toi)" : "")).join(", ")}
                </p>
            )}
        </section>
    );
}

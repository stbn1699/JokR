import "./Multi.scss";
import "./Salon.scss";
import {useEffect, useRef, useState} from "react";
import {Link, useNavigate, useParams} from "react-router-dom";
import {FaArrowLeft, FaBook, FaCheck, FaDoorOpen, FaLink, FaShareAlt, FaWifi} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import {multiService, type RoomGameCode, type RoomView} from "../../Services/multi.service.ts";
import Avatar from "../Avatar/Avatar.tsx";
import IdentityForm from "./IdentityForm.tsx";
import {useRoom} from "./useRoom.ts";
import DuelPlay from "./GameBoard.tsx";
import Sheet from "../Sheet/Sheet.tsx";
import Lobby from "./Lobby.tsx";
import Results from "./Results.tsx";
import {multiGameName, OWN_HUD, WAITS_END} from "./multiGames.ts";
import {useActivity} from "../../Services/useActivity.ts";
import {useGameFocus} from "../../Services/gameFocus.ts";
import {useInvite} from "./useInvite.ts";
import RulesDialog from "./rules/RulesDialog.tsx";

/**
 * Salon multijoueur (/multijoueur/:code), la page qu'ouvre le lien partagé. C'est un écran à part, plein écran :
 * ni header ni barre du bas du site, ni pied de page, son propre fond (Salon.scss) et sa propre barre en haut
 * (Quitter, le jeu, le code à partager).
 * - Pas encore dans le salon : un joueur connecté y entre tout seul ; un invité donne son pseudo (ou se connecte).
 * - Dans le salon : le salon d'attente (jeu choisi, places, invitation, lancement ; voir Lobby) ou la partie (joueurs,
 *   points, spectateurs et le jeu). En partie, le chef peut ramener tout le monde au salon d'attente (pour changer de jeu).
 * - Partie finie : l'écran de résultat (podium ou vainqueur) pour ceux qui étaient là, jusqu'à « Retour au salon » ;
 *   il disparaît aussi dès que le chef lance une nouvelle partie (on n'est plus au salon d'attente).
 */

/** Écran du salon affiché : <html> le sait (fond du salon, pied de page et bouton « Un bug ? » cachés). */
function useSalonScreen() {
    useGameFocus(true);
    useEffect(() => {
        document.documentElement.classList.add("in-salon");
        return () => document.documentElement.classList.remove("in-salon");
    }, []);
}

export default function RoomPage() {
    const code = (useParams().code ?? "").toUpperCase();
    const navigate = useNavigate();
    const {isLoggedIn, username, refresh: refreshCredits} = useAuth();
    const {room, closed, offline, refresh} = useRoom<{ turn: number }>(code);
    const [joinError, setJoinError] = useState<string | null>(null);
    const joining = useRef(false);
    // dernier résultat refermé (« Retour au salon »)
    const [seenResult, setSeenResult] = useState<number | null>(null);
    // manche qu'on a regardée en direct (le résultat de la manche n porte le numéro n + 1), et manche finie dont l'animation du dernier coup est terminée (WAITS_END) : en
    // attendant, la partie reste affichée au lieu de sauter tout de suite à l'écran de résultat
    const [playedRound, setPlayedRound] = useState<number | null>(null);
    const [settledRound, setSettledRound] = useState<number | null>(null);
    if (room && room.phase === "playing" && playedRound !== room.round) setPlayedRound(room.round);
    // Le salon est un écran à part : le header du site est caché, « Quitter » est dans la barre du salon
    useSalonScreen();

    const result = room?.result ?? null;
    const finishing = room?.phase === "lobby" && result !== null && !result.forfeit && WAITS_END.includes(result.game) && playedRound !== null && playedRound + 1 === result.id && settledRound !== result.id;
    // mise à jour du site : on attend la fin de la partie (et de l'animation du dernier coup), spectateurs compris
    useActivity({page: "multi", busy: !closed && !!room && room.you !== null && (room.phase === "playing" || finishing)});

    // mise en crédits : solde relu quand elle est retirée, puis quand la partie est réglée (le serveur l'écrit juste après)
    const betting = !!room && room.bet !== null && room.seats.includes(room.you ?? "");
    useEffect(() => {
        if (!betting) return;
        void refreshCredits();
        return () => void window.setTimeout(() => void refreshCredits(), 1200);
        // seulement au début et à la fin
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [betting]);
    const [leaving, setLeaving] = useState(false);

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
            <main className="multi-room salon salon-center">
                <h1>Salon {code}</h1>
                <p>{closed}</p>
                <Link to="/multijoueur" className="salon-go">Retour au multijoueur</Link>
            </main>
        );
    }
    if (!room) return <main className="multi-room salon salon-center"><p className="salon-waiting"><span className="salon-dots" aria-hidden><i/><i/><i/></span> Chargement du salon</p></main>;

    if (room.you === null) {
        const host = room.members.find(m => m.id === room.hostId);
        return (
            <main className="multi-room salon salon-center">
                <Link to="/multijoueur" className="salon-corner-back"><FaArrowLeft aria-hidden/> Multijoueur</Link>
                {joinError ? (
                    <>
                        <p className="multi-error" role="alert">{joinError}</p>
                        <Link to="/multijoueur" className="salon-btn">Retour au multijoueur</Link>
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

    // la partie qui vient de finir reste affichée (mêmes éléments : la table n'est pas recréée), avec les places et le
    // plateau final du résultat
    const shown: RoomView<{ turn: number }> = finishing ? {
        ...room, game: result.game, bet: result.bet, seats: [...result.players].sort((x, y) => x.seat - y.seat).map(p => p.id), state: result.state as { turn: number },
    } : room;

    return (
        <main className={`multi-room salon phase-${finishing ? "playing" : room.phase} game-${shown.game}`}>
            <RoomBar room={room} offline={offline} onLeave={() => betting ? setLeaving(true) : leave()}/>
            {leaving && betting && (
                <Sheet label="Quitter la partie" title="Quitter la partie ?" onClose={() => setLeaving(false)}>
                    <div className="salon-forfeit">
                        <p>Des crédits sont en jeu : si tu quittes maintenant, tu perds ta mise de <strong>{room.bet} crédits</strong>.</p>
                        <button type="button" className="salon-btn primary" onClick={() => setLeaving(false)}>Continuer la partie</button>
                        <button type="button" className="salon-btn" onClick={leave}>Quitter et perdre ma mise</button>
                    </div>
                </Sheet>
            )}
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
    const {invite, copied, share} = useInvite(room.code);
    const [rules, setRules] = useState(false);
    const playing = room.phase === "playing";
    return (
        <header className="salon-bar">
            <button type="button" className="salon-bar-btn" onClick={onLeave} title="Quitter le salon">
                <FaArrowLeft aria-hidden/> <span>Quitter</span>
            </button>
            <div className="salon-bar-title">
                <small>{playing ? "En partie" : "Salon"}</small>
                <strong>{playing ? multiGameName(room.game) : `de ${room.members.find(m => m.id === room.hostId)?.name ?? room.code}`}</strong>
            </div>
            <div className="salon-bar-end">
                {offline && <span className="salon-offline" title="Connexion perdue, on réessaie…" role="status"><FaWifi aria-hidden/> <span>Connexion perdue…</span></span>}
                {playing && (
                    <button type="button" className="salon-bar-btn" title="Règles du jeu" onClick={() => setRules(true)}>
                        <FaBook aria-hidden/> <span>Règles</span>
                    </button>
                )}
                {playing && room.you === room.hostId && room.bet === null && (
                    <button type="button" className="salon-bar-btn" title={room.game === "poker" ? "Arrêter la table à la fin de la main" : "Revenir au salon d'attente (changer de jeu)"}
                            onClick={() => void multiService.toLobby(room.code).catch(() => undefined)}>
                        <FaDoorOpen aria-hidden/> <span>Salon</span>
                    </button>
                )}
                <button type="button" className="salon-bar-code" onClick={invite} title={share ? "Inviter" : "Copier le lien du salon"}>
                    {copied ? <FaCheck aria-hidden/> : share ? <FaShareAlt aria-hidden/> : <FaLink aria-hidden/>}
                    <span>{copied ? "Copié" : room.code}</span>
                </button>
            </div>
            {rules && <RulesDialog game={room.game} settings={room.settings} onClose={() => setRules(false)}/>}
        </header>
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
                                {!m.online && <small className="multi-away">{m.replaced ? "un robot joue" : "hors ligne"}</small>}
                            </span>
                            <strong className="multi-score" title="Manches gagnées">{room.scores[m.id] ?? 0}</strong>
                        </>
                    ) : <span className="multi-player-name">{room.gone.find(g => g.id === room.seats[seat])?.name ?? "En attente d'un joueur…"}</span>}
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

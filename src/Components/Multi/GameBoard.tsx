import {sound} from "../../Services/sound.ts";
import {FaCoins} from "react-icons/fa";
import {type ReactNode, useEffect, useRef, useState} from "react";
import type {MorpionState} from "../../../backend/src/utils/morpion.ts";
import type {UltimeState} from "../../../backend/src/utils/morpionUltime.ts";
import type {QuatreState} from "../../../backend/src/utils/quatreEnLigne.ts";
import type {YamsState} from "../../../backend/src/utils/yams.ts";
import type {BillardMove, BillardState} from "../../../backend/src/utils/billard.ts";
import type {FootState} from "../../../backend/src/utils/foot.ts";
import type {ChromoView} from "../../../backend/src/utils/chromo.ts";
import type {PokerTableState} from "../../../backend/src/utils/pokerTable.ts";
import {multiService, type RoomGameCode, type RoomView} from "../../Services/multi.service.ts";
import {MorpionBoard} from "./Morpion.tsx";
import UltimeBoard from "./Ultime.tsx";
import QuatreBoard from "./Quatre.tsx";
import YamsBoard from "./Yams.tsx";
import BillardBoard from "./Billard.tsx";
import FootBoard from "./Foot.tsx";
import ChromoBoard from "./Chromo.tsx";
import PokerTable from "./PokerTable.tsx";
import {OWN_HUD} from "./multiGames.ts";

/**
 * Plateaux des jeux du salon et partie en 1 contre 1 au tour par tour.
 * - GameBoard : le plateau d'un jeu (avec `onPlay` : jouable ; `small` : plateau final de l'écran de résultat)
 * - DuelPlay : « À toi de jouer » / « Au tour de … » (ou « Tu regardes la partie »), le plateau, l'envoi du coup.
 *   Le plateau se met à jour avec la nouvelle version du salon (useRoom) ; le dernier coup mène à l'écran de résultat.
 */

// players : noms des joueurs dans l'ordre des places (feuille de score du Yams) ; you : ma place (-1 : spectateur)
// marks, discs : signes (morpion, morpion ultime) et jetons (quatre en ligne) de chaque place (boutique)
// room : le salon (billard : avatars et manches dans sa barre des joueurs ; Yams : les dés du joueur dont c'est le tour) ; onSettled : partie finie et animée (jeux de WAITS_END)
type BoardProps = {
    game: RoomGameCode; state: unknown; onPlay?: (move: unknown) => void | Promise<boolean>; small?: boolean; players: string[]; you?: number;
    room?: RoomView; onSettled?: () => void; marks?: (string | null)[]; discs?: (string | null)[];
};

export function GameBoard({game, state, onPlay, small, players, you = -1, room, onSettled, marks, discs}: BoardProps): ReactNode {
    switch (game) {
        case "morpion":
            return <MorpionBoard state={state as MorpionState} onPlay={onPlay} small={small} you={you} marks={marks} onSettled={onSettled}/>;
        case "ultime":
            return <UltimeBoard state={state as UltimeState} onPlay={onPlay} small={small} you={you} marks={marks} onSettled={onSettled}/>;
        case "quatre":
            return <QuatreBoard state={state as QuatreState} onPlay={onPlay} small={small} you={you} discs={discs} onSettled={onSettled}/>;
        case "yams":
            return <YamsBoard state={state as YamsState} onPlay={onPlay} small={small} players={players} you={you} room={room} onSettled={onSettled}/>;
        case "chromo":
            return <ChromoBoard state={state as ChromoView} onPlay={onPlay} small={small} players={players} you={you} room={room} onSettled={onSettled}/>;
        case "billard":
            return <BillardBoard state={state as BillardState} onPlay={onPlay as ((move: BillardMove) => void) | undefined} small={small}
                                 players={players} you={you} room={room} onSettled={onSettled}/>;
        case "foot":
            return <FootBoard state={state as FootState} onPlay={onPlay} small={small} players={players} you={you} room={room} onSettled={onSettled}/>;
        case "poker":
            // écran de résultat : la dernière main a déjà été montrée à la table
            return small ? null : <PokerTable state={state as PokerTableState} onPlay={onPlay} players={players} you={you} room={room} onSettled={onSettled}/>;
    }
}

// Match en plusieurs victoires, ou course aux points : le total de chacun, et la fin de la dernière partie
function SeriesBar({room, series}: { room: RoomView; series: NonNullable<RoomView["series"]> }) {
    const name = (seat: number) => room.members.find(m => m.id === room.seats[seat])?.name ?? "?";
    return (
        <div className={`series-bar ${series.between ? "between" : ""}`}>
            <p>{series.unit === "wins" ? `Premier à ${series.target} victoires` : `Premier à ${series.target} points`}</p>
            <ul>
                {series.tally.map((total, seat) => (
                    <li key={seat} className={room.seats[seat] === room.you ? "me" : ""}><span>{name(seat)}</span> <strong>{total}</strong></li>
                ))}
            </ul>
            {series.between && (
                <p className="series-next" role="status">
                    {series.won.length ? `${series.won.map(name).join(" et ")} gagne la partie !` : "Match nul !"} La suivante arrive…
                </p>
            )}
        </div>
    );
}

// Partie avec une mise : le pot, et le temps qu'il reste pour jouer (après, un robot joue le coup)
function BetBar({room, myTurn}: { room: RoomView; myTurn: boolean }) {
    const {bet, clock} = room;
    if (bet === null) return null;
    return (
        <p className={`bet-bar ${myTurn ? "mine" : ""}`} title="Le gagnant prend tout. Quitter la partie, c'est perdre sa mise.">
            <span><FaCoins aria-hidden/> Pot <strong>{(bet * room.seats.length).toLocaleString("fr-FR")}</strong></span>
            {room.gone.length > 0 && <small>{room.gone.map(m => m.name).join(", ")} : parti, un robot finit</small>}
            {clock && <i key={room.version} aria-hidden style={{animationDuration: `${clock.ms}ms`, animationDelay: `${clock.left - clock.ms}ms`}}/>}
        </p>
    );
}

export default function DuelPlay({room, onSettled}: { room: RoomView<{ turn: number }>; onSettled?: () => void }) {
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const state = room.state;
    const mySeat = room.seats.indexOf(room.you ?? "");
    const series = room.series;
    const between = !!series?.between;
    // partie finie, encore affichée le temps de voir le dernier coup
    const end = state as { winner?: number | null; draw?: boolean; over?: boolean } | null;
    const over = !!end && ((end.winner ?? null) !== null || end.draw === true || end.over === true);
    const myTurn = !!state && mySeat >= 0 && mySeat === state.turn && !between;

    // Son « à toi » quand vient mon tour. Les coups eux-mêmes sonnent dans chaque plateau (crayon, jetons, billes, dés).
    const turn = state?.turn;
    const firstTurn = useRef(true);
    useEffect(() => {
        if (turn === undefined) return;
        if (firstTurn.current) {
            firstTurn.current = false;
            return;
        }
        // le temps que le signe se trace ou que le jeton tombe
        if (myTurn && !over) window.setTimeout(() => sound.game("turn"), ["morpion", "ultime", "quatre", "yams", "chromo", "poker"].includes(room.game) ? 750 : 350);
        // seulement quand le tour change
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [turn]);

    if (!state) return null;
    const name = (room.members.find(m => m.id === room.seats[state.turn]) ?? room.gone.find(m => m.id === room.seats[state.turn]))?.name ?? "?";
    // coups permis hors de son tour : la table de poker, et le choix des formations au foot
    const freeMove = mySeat >= 0 && (room.game === "poker" || room.game === "foot" && (state as unknown as FootState).phase === "formation");
    const ownHud = OWN_HUD.includes(room.game);
    const winner = end?.winner ?? null;
    const endText = end?.over ? "Partie terminée" : winner === null ? "Match nul" : winner === mySeat ? "Tu as gagné !" : `${room.members.find(m => m.id === room.seats[winner])?.name ?? "?"} gagne !`;

    // rend false si le serveur a refusé le coup
    const play = (move: unknown): Promise<boolean> => {
        setSending(true);
        setError(null);
        return multiService.play(room.code, move).then(() => true)
            .catch(err => {
                setError(err instanceof Error ? err.message : "Une erreur est survenue.");
                return false;
            })
            .finally(() => setSending(false));
    };

    return (
        <section className={`duel-play game-${room.game} ${series ? "with-series" : ""} ${room.bet !== null ? "with-bet" : ""}`}>
            <BetBar room={room} myTurn={myTurn && !over}/>
            {series && <SeriesBar room={room} series={series}/>}
            {!ownHud && mySeat < 0 && <p className="morpion-watching">Tu regardes la partie</p>}
            {!ownHud && !between && (
                <p className={`morpion-status ${myTurn && !over ? "mine" : ""}`} aria-live="polite">
                    {over ? endText : myTurn ? "À toi de jouer" : `Au tour de ${name}`}
                </p>
            )}
            <GameBoard game={room.game} state={state} onPlay={(myTurn || freeMove) && !sending && room.phase === "playing" ? play : undefined} you={mySeat}
                       room={room} onSettled={onSettled} marks={room.seats.map(id => room.members.find(m => m.id === id)?.marks ?? null)}
                       discs={room.seats.map(id => room.members.find(m => m.id === id)?.discs ?? null)}
                       players={room.seats.map(id => (room.members.find(m => m.id === id) ?? room.gone.find(m => m.id === id))?.name ?? "?")}/>
            {error && <p className="multi-error" role="alert">{error}</p>}
        </section>
    );
}

import {type ReactNode, useState} from "react";
import type {MorpionState} from "../../../backend/src/utils/morpion.ts";
import type {UltimeState} from "../../../backend/src/utils/morpionUltime.ts";
import type {QuatreState} from "../../../backend/src/utils/quatreEnLigne.ts";
import type {YamsState} from "../../../backend/src/utils/yams.ts";
import type {PresidentView} from "../../../backend/src/utils/president.ts";
import {multiService, type RoomGameCode, type RoomView} from "../../Services/multi.service.ts";
import {MorpionBoard} from "./Morpion.tsx";
import UltimeBoard from "./Ultime.tsx";
import QuatreBoard from "./Quatre.tsx";
import YamsBoard from "./Yams.tsx";
import PresidentBoard from "./President.tsx";

/**
 * Plateaux des jeux du salon et partie en 1 contre 1 au tour par tour.
 * - GameBoard : le plateau d'un jeu (avec `onPlay` : jouable ; `small` : plateau final de l'écran de résultat)
 * - DuelPlay : « À toi de jouer » / « Au tour de … » (ou « Tu regardes la partie »), le plateau, l'envoi du coup.
 *   Le plateau se met à jour avec la nouvelle version du salon (useRoom) ; le dernier coup mène à l'écran de résultat.
 */

// players : noms des joueurs dans l'ordre des places (feuille de score du Yams) ; you : ma place (-1 : spectateur)
type BoardProps = { game: RoomGameCode; state: unknown; onPlay?: (move: unknown) => void; small?: boolean; players: string[]; you?: number };

export function GameBoard({game, state, onPlay, small, players, you = -1}: BoardProps): ReactNode {
    switch (game) {
        case "morpion":
            return <MorpionBoard state={state as MorpionState} onPlay={onPlay} small={small}/>;
        case "ultime":
            return <UltimeBoard state={state as UltimeState} onPlay={onPlay} small={small}/>;
        case "quatre":
            return <QuatreBoard state={state as QuatreState} onPlay={onPlay} small={small}/>;
        case "yams":
            return <YamsBoard state={state as YamsState} onPlay={onPlay} small={small} players={players} you={you}/>;
        case "president":
            return <PresidentBoard state={state as PresidentView} onPlay={onPlay} small={small} players={players} you={you}/>;
    }
}

export default function DuelPlay({room}: { room: RoomView<{ turn: number }> }) {
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const state = room.state;
    if (!state) return null;

    const mySeat = room.seats.indexOf(room.you ?? "");
    const myTurn = mySeat === state.turn;
    const name = room.members.find(m => m.id === room.seats[state.turn])?.name ?? "?";

    const play = (move: unknown) => {
        setSending(true);
        setError(null);
        multiService.play(room.code, move)
            .catch(err => setError(err instanceof Error ? err.message : "Une erreur est survenue."))
            .finally(() => setSending(false));
    };

    return (
        <section className={`duel-play game-${room.game}`}>
            {mySeat < 0 && <p className="morpion-watching">Tu regardes la partie</p>}
            <p className={`morpion-status ${myTurn ? "mine" : ""}`} aria-live="polite">
                {myTurn ? "À toi de jouer" : `Au tour de ${name}`}
            </p>
            <GameBoard game={room.game} state={state} onPlay={myTurn && !sending ? play : undefined} you={mySeat}
                       players={room.seats.map(id => room.members.find(m => m.id === id)?.name ?? "?")}/>
            {error && <p className="multi-error" role="alert">{error}</p>}
        </section>
    );
}

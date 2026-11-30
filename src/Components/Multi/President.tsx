import {useState} from "react";
import {
    cardValue, presidentCanPlay, presidentTitle, type PresidentView,
} from "../../../backend/src/utils/president.ts";

/**
 * Président dans un salon.
 * - En haut, les autres joueurs dans l'ordre du jeu (après moi) : nombre de cartes, « à son tour », « passe », ou leur
 *   titre une fois leur main vidée.
 * - Au milieu, le pli en cours (le dernier coup en grand, les précédents dessous), ou le pli qui vient d'être ramassé.
 * - En bas, ma main : je clique sur les cartes d'une même valeur (cliquer une autre valeur repart de celle-ci), puis
 *   « Jouer » ; « Passer » quand le pli est ouvert. Je ne reçois que ma main (le serveur cache les autres).
 * - `small` : l'ordre d'arrivée avec les titres (écran de résultat).
 */

const VALUES = ["3", "4", "5", "6", "7", "8", "9", "10", "V", "D", "R", "A", "2"];
const SUITS = ["♣", "♦", "♥", "♠"];
const SUIT_NAMES = ["trèfle", "carreau", "cœur", "pique"];

const cardLabel = (card: number) => `${VALUES[cardValue(card)]} de ${SUIT_NAMES[card % 4]}`;

export function PlayingCard({card, selected = false, onClick, size = "normal"}: {
    card: number; selected?: boolean; onClick?: () => void; size?: "normal" | "small";
}) {
    const suit = card % 4;
    const red = suit === 1 || suit === 2;
    const face = (
        <>
            <span className="playing-card-corner">{VALUES[cardValue(card)]}<br/>{SUITS[suit]}</span>
            <span className="playing-card-suit">{SUITS[suit]}</span>
        </>
    );
    const className = `playing-card ${red ? "red" : ""} ${selected ? "selected" : ""} ${size}`;
    return onClick ? (
        <button type="button" className={`${className} playable`} aria-pressed={selected} aria-label={cardLabel(card)} onClick={onClick}>{face}</button>
    ) : <span className={className} role="img" aria-label={cardLabel(card)}>{face}</span>;
}

type PresidentBoardProps = { state: PresidentView; onPlay?: (move: unknown) => void; small?: boolean; players: string[]; you: number };

export default function PresidentBoard({state, onPlay, small = false, players, you}: PresidentBoardProps) {
    const [selected, setSelected] = useState<number[]>([]);
    const n = players.length;
    const rankOf = (seat: number) => state.finished.indexOf(seat) + 1;

    if (small) {
        return (
            <ol className="president-order">
                {state.finished.map((seat, i) => (
                    <li key={seat}><strong>{presidentTitle(i + 1, n)}</strong> · {players[seat]}</li>
                ))}
            </ol>
        );
    }

    // sélection encore valable (cartes toujours en main)
    const chosen = selected.filter(c => state.hand.includes(c));
    const canPlay = !!onPlay && presidentCanPlay(state.pile, state.hand, chosen);
    const top = state.pile.at(-1);

    const pick = (card: number) => {
        if (chosen.includes(card)) return setSelected(chosen.filter(c => c !== card));
        const sameValue = chosen.length > 0 && cardValue(chosen[0]!) === cardValue(card);
        setSelected(sameValue ? [...chosen, card] : [card]);
    };

    const play = () => {
        onPlay?.({play: chosen});
        setSelected([]);
    };

    // les autres joueurs, dans l'ordre du jeu à partir de moi (tout le monde pour un spectateur)
    const others = Array.from({length: n}, (_, k) => (Math.max(you, 0) + (you >= 0 ? k + 1 : k)) % n).filter(seat => seat !== you);
    const myRank = you >= 0 ? rankOf(you) : 0;

    return (
        <div className="president">
            <div className="president-others">
                {others.map(seat => {
                    const rank = rankOf(seat);
                    return (
                        <div key={seat} className={`president-seat ${state.turn === seat && !state.over ? "turn" : ""} ${rank ? "done" : ""}`}>
                            <strong>{players[seat]}</strong>
                            {rank ? <small className="president-title">{presidentTitle(rank, n)}</small> : (
                                <>
                                    <span className="president-backs" aria-label={`${state.counts[seat]} cartes`}>
                                        <span className="card-back" aria-hidden/> ×{state.counts[seat]}
                                    </span>
                                    <small>{state.turn === seat ? "à son tour" : state.passed[seat] ? "passe" : " "}</small>
                                </>
                            )}
                        </div>
                    );
                })}
            </div>

            <div className="president-table">
                {top ? (
                    <>
                        {state.pile.length > 1 && (
                            <div className="president-under" aria-label="Coups précédents">
                                {state.pile.slice(-4, -1).map((p, i) => (
                                    <span key={i} className="president-play">
                                        {p.cards.map(c => <PlayingCard key={c} card={c} size="small"/>)}
                                    </span>
                                ))}
                            </div>
                        )}
                        <div className="president-play top">
                            {top.cards.map(c => <PlayingCard key={c} card={c}/>)}
                        </div>
                        <p className="president-who">{top.seat === you ? "Toi" : players[top.seat]}</p>
                    </>
                ) : (
                    <>
                        {state.cleared && (
                            <div className="president-play cleared">
                                {state.cleared.cards.map(c => <PlayingCard key={c} card={c} size="small"/>)}
                            </div>
                        )}
                        <p className="president-who">
                            {state.cleared ? `Pli ramassé (${state.cleared.seat === you ? "toi" : players[state.cleared.seat]}) · ` : ""}
                            {state.turn === you ? "À toi d'ouvrir le pli" : `${players[state.turn]} ouvre le pli`}
                        </p>
                    </>
                )}
            </div>

            {you >= 0 && (
                myRank ? (
                    <p className="president-done">Tu as vidé ta main : <strong>{presidentTitle(myRank, n)}</strong> !</p>
                ) : (
                    <div className="president-me">
                        <div className="president-hand" aria-label="Ma main">
                            {state.hand.map(c => (
                                <PlayingCard key={c} card={c} selected={chosen.includes(c)} onClick={onPlay ? () => pick(c) : undefined}/>
                            ))}
                        </div>
                        {onPlay && (
                            <div className="multi-actions">
                                <button type="button" className="multi-btn primary big" disabled={!canPlay} onClick={play}>
                                    Jouer{chosen.length > 1 ? ` (${chosen.length})` : ""}
                                </button>
                                <button type="button" className="multi-btn big" disabled={!top} onClick={() => onPlay({pass: true})}>Passer</button>
                            </div>
                        )}
                        {onPlay && (
                            <p className="morpion-hint">
                                {top ? `Pose ${top.cards.length} carte${top.cards.length > 1 ? "s" : ""} plus forte${top.cards.length > 1 ? "s" : ""} que ${VALUES[cardValue(top.cards[0]!)]}, ou passe.`
                                    : "Ouvre avec 1 à 4 cartes de même valeur. Ordre : 3 … R, A, 2."}
                            </p>
                        )}
                    </div>
                )
            )}
        </div>
    );
}

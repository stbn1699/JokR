import "./PokerTable.scss";
import {type CSSProperties, useEffect, useRef, useState} from "react";
import {FaCoins} from "react-icons/fa";
import {type Card, cardBackImage, cardImage} from "../../../backend/src/utils/blackjack.ts";
import {bestHand} from "../../../backend/src/utils/pokerHands.ts";
import {POKER_MAX_DISCARDS, pokerOptions, pokerPot, type PokerTableState} from "../../../backend/src/utils/pokerTable.ts";
import {useAuth} from "../../Context/authContext.ts";
import type {RoomView} from "../../Services/multi.service.ts";
import {sound} from "../../Services/sound.ts";
import Avatar from "../Avatar/Avatar.tsx";

/**
 * Table de poker d'un salon (règles : backend/src/utils/pokerTable.ts), fermé à 5 cartes ou Texas Hold'em.
 * - En haut, les autres joueurs : jetons, dernière action, cartes cachées, montrées à la fin de la main.
 * - Au milieu, le tapis : cartes communes, pot, et ce qui se passe.
 * - En bas, mes cartes et mes choix : se coucher, parole ou suivre, relancer (curseur et raccourcis) ; au poker fermé,
 *   toucher les cartes à changer. La barre sous un joueur montre le temps qu'il lui reste.
 * La table peut se quitter sans quitter le salon. Pour des crédits, le solde du compte est relu au début et à la fin.
 */

type Props = {
    state: PokerTableState; onPlay?: (move: unknown) => void; players: string[]; you: number; room?: RoomView; onSettled?: () => void;
};

const fr = (n: number) => n.toLocaleString("fr-FR");
const SUIT_NAMES: Record<Card["suit"], string> = {coeur: "cœur", carreau: "carreau", pique: "pique", trefle: "trèfle"};
const cardName = (c: Card) => `${c.rank} de ${SUIT_NAMES[c.suit]}`;
const same = (a: Card, b: Card) => a.rank === b.rank && a.suit === b.suit;

const STREET_NAMES: Record<PokerTableState["street"], string> = {
    open: "Premier tour de mises", draw: "On change ses cartes", last: "Dernier tour de mises",
    preflop: "Premier tour de mises", flop: "Flop", turn: "Tournant", river: "Rivière", showdown: "Fin de la main", wait: "En attente",
};

function CardImg({card, className = "", index = 0}: { card: Card | null; className?: string; index?: number }) {
    return <img className={`ptable-card ${className}`} style={{"--i": index} as CSSProperties} src={card ? cardImage(card) : cardBackImage()}
                alt={card ? cardName(card) : "Carte cachée"} draggable={false}/>;
}

// Temps restant pour parler : une barre qui se vide, calée sur ce que le serveur a envoyé
function Clock({room, turn}: { room?: RoomView; turn: string }) {
    if (!room?.clock) return null;
    const {left, ms} = room.clock;
    return <span key={`${turn}-${room.version}`} className="ptable-clock" aria-hidden
                 style={{animationDuration: `${ms}ms`, animationDelay: `${left - ms}ms`}}/>;
}

// Choix d'un tour de mises ; `key` par action : le montant repart du minimum
function Bets({state, seat, onPlay}: { state: PokerTableState; seat: number; onPlay?: (move: unknown) => void }) {
    const {toCall, minTo, maxTo, canRaise} = pokerOptions(state, seat);
    const me = state.players[seat]!;
    const [to, setTo] = useState(minTo);
    const pot = pokerPot(state);
    const clamp = (n: number) => Math.min(maxTo, Math.max(minTo, Math.round(n)));
    const act = (move: unknown, chip = true) => {
        sound.game(chip ? "chip" : "cardSlide");
        onPlay?.(move);
    };
    const allIn = to >= maxTo;
    const shortcuts = [
        {label: "Min", value: minTo},
        {label: "½ pot", value: clamp(state.current + (pot + toCall) / 2)},
        {label: "Pot", value: clamp(state.current + pot + toCall)},
        {label: "Tapis", value: maxTo},
    ].filter((x, i, all) => x.label === "Tapis" || x.value < maxTo && all.findIndex(y => y.value === x.value) === i);
    return (
        <div className="ptable-bets">
            {canRaise && minTo < maxTo && (
                <div className="ptable-raise">
                    <input type="range" min={minTo} max={maxTo} step={1} value={to} disabled={!onPlay} aria-label="Montant de la mise"
                           onChange={e => setTo(clamp(Number(e.target.value)))}/>
                    <div>
                        {shortcuts.map(s => (
                            <button key={s.label} type="button" className={`salon-btn small ${to === s.value ? "primary" : ""}`} disabled={!onPlay}
                                    onClick={() => setTo(s.value)}>{s.label}</button>
                        ))}
                    </div>
                </div>
            )}
            <div className="ptable-choices">
                <button type="button" className="multi-btn" disabled={!onPlay} onClick={() => act({type: "fold"}, false)}>Se coucher</button>
                <button type="button" className="multi-btn" disabled={!onPlay} onClick={() => act({type: toCall > 0 ? "call" : "check"}, toCall > 0)}>
                    {toCall === 0 ? "Parole" : toCall >= me.stack ? `Tapis ${fr(toCall)}` : `Suivre ${fr(toCall)}`}
                </button>
                {canRaise && (
                    <button type="button" className="multi-btn primary" disabled={!onPlay} onClick={() => act({type: "raise", to})}>
                        {allIn ? `Tapis ${fr(maxTo)}` : state.current === 0 ? `Miser ${fr(to)}` : `Relancer à ${fr(to)}`}
                    </button>
                )}
            </div>
        </div>
    );
}

export default function PokerTable({state, onPlay, players, you, room, onSettled}: Props) {
    const {refresh} = useAuth();
    const me = state.players[you];
    const seated = !!me && !me.left;
    const myTurn = seated && state.turn === you;
    const [discard, setDiscard] = useState<number[]>([]);
    const [leaving, setLeaving] = useState(false);
    const {showdown} = state;
    const name = (seat: number) => seat === you ? "Toi" : players[seat] ?? "?";

    // crédits : solde relu une fois la cave retirée, puis rendue (le serveur l'écrit juste après)
    const playing = state.real && seated;
    useEffect(() => {
        if (!playing) return;
        void refresh();
        return () => void window.setTimeout(() => void refresh(), 1200);
        // seulement en s'asseyant et en partant
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playing]);

    // nouvelle main : cartes distribuées ; fin de main : jetons ramassés
    const first = useRef(true);
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        if (showdown) sound.game(showdown.wins[you] ? "win" : "chip");
        else if (state.street !== "wait") sound.game("cardSlide");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [state.hand, state.street]);

    // table finie : le résultat a déjà été montré avec la dernière main
    useEffect(() => {
        if (!state.over || !onSettled) return;
        const timer = window.setTimeout(onSettled, 300);
        return () => window.clearTimeout(timer);
    }, [state.over, onSettled]);

    const order = state.players.map((_, i) => (Math.max(you, 0) + i) % state.players.length).filter(seat => seat !== you);
    // cartes de la main gagnante, à faire ressortir
    const winning = showdown ? showdown.hands.flatMap((h, seat) => h && showdown.wins[seat]! > 0 ? h.cards : []) : [];
    const hot = (card: Card | null) => !!card && winning.some(w => same(w, card));
    const mine = (me?.cards ?? []).filter((c): c is Card => c !== null);
    const myHand = seated && mine.length > 0 && !me.folded && mine.length + state.board.length >= 5 ? bestHand([...mine, ...state.board]).name : null;
    const drawing = myTurn && state.street === "draw";
    const chosen = drawing ? discard.filter(i => i < mine.length) : [];
    const bet = showdown || state.street === "wait" ? 0 : pokerPot(state);
    const won = showdown ? showdown.wins.reduce((a, b) => a + b, 0) : 0;

    const toggle = (i: number) => {
        if (!chosen.includes(i) && chosen.length >= POKER_MAX_DISCARDS) return;
        sound.game("cardSlide");
        setDiscard(chosen.includes(i) ? chosen.filter(c => c !== i) : [...chosen, i]);
    };
    const draw = () => {
        sound.game("cardSlide");
        onPlay?.({type: "draw", discard: chosen});
        setDiscard([]);
    };

    const status = showdown
        ? showdown.wins.flatMap((w, seat) => w > 0 ? [`${seat === you ? "Tu gagnes" : `${name(seat)} gagne`} ${fr(w)}${showdown.hands[seat] ? ` (${showdown.hands[seat].name})` : ""}`] : []).join(" · ")
        : state.street === "wait" ? "On attend un autre joueur pour donner les cartes"
            : drawing ? `Touche jusqu'à ${POKER_MAX_DISCARDS} cartes à changer`
                : myTurn ? "À toi de jouer" : state.turn >= 0 ? `Au tour de ${name(state.turn)}` : "";

    return (
        <div data-sound="off" className={`ptable ${state.variant} ${myTurn ? "my-turn" : ""}`}>
            <ol className="ptable-seats" aria-label="Joueurs">
                {order.map(seat => {
                    const p = state.players[seat]!;
                    const m = room?.members.find(x => x.id === room.seats[seat]) ?? room?.gone.find(x => x.id === room.seats[seat]);
                    const out = p.left || p.folded || !p.dealt;
                    return (
                        <li key={seat} className={`ptable-seat ${state.turn === seat ? "active" : ""} ${out ? "out" : ""} ${showdown?.wins[seat] ? "winner" : ""} ${showdown && p.cards.some(c => c) ? "shown" : ""}`}>
                            <span className="ptable-who">
                                <Avatar seed={m?.avatar ?? null} fallback={players[seat] ?? "?"} size={2.2}/>
                                <span>
                                    <strong>{players[seat]}{seat === state.dealer && <i className="ptable-dealer" title="Donneur">D</i>}</strong>
                                    <small className="ptable-stack"><FaCoins aria-hidden/> {fr(p.stack)}</small>
                                </span>
                            </span>
                            <span className="ptable-mini">
                                {p.dealt && !p.folded && p.cards.map((c, i) => <CardImg key={i} card={c} className={hot(c) ? "hot" : ""}/>)}
                            </span>
                            <small className="ptable-last">{showdown?.hands[seat]?.name ?? (p.left ? "Parti" : p.away ? "Absent" : p.stack === 0 && !p.dealt ? "Plus de jetons" : p.last ?? "")}</small>
                            {state.turn === seat && <Clock room={room} turn={`${state.hand}-${state.moves}`}/>}
                        </li>
                    );
                })}
            </ol>

            <div className="ptable-felt">
                <small>{STREET_NAMES[state.street]}{state.closing && " · dernière main"}</small>
                {state.variant === "holdem" && (
                    <div className="ptable-board" aria-label="Cartes communes">
                        {Array.from({length: 5}, (_, i) => state.board[i]
                            ? <CardImg key={`${state.hand}-${i}`} card={state.board[i]} index={i % 3} className={hot(state.board[i]) ? "hot" : showdown ? "cold" : ""}/>
                            : <span key={i} className="ptable-hole"/>)}
                    </div>
                )}
                <p className="ptable-pot"><FaCoins aria-hidden/> Pot <strong>{fr(showdown ? won : bet)}</strong></p>
                <p className={`ptable-status ${myTurn ? "mine" : ""}`} aria-live="polite">{status}</p>
                <small>{state.real ? "Crédits" : "Faux jetons"} · {state.variant === "ferme" ? `ante ${fr(state.small)}, mise minimum ${fr(state.big)}`
                    : `blinds ${fr(state.small)} et ${fr(state.big)}`}</small>
            </div>

            {seated ? (
                <section className={`ptable-me ${showdown?.wins[you] ? "winner" : ""}`} aria-label="Ma main">
                    <div className={`ptable-hand ${me.folded ? "folded" : ""}`}>
                        {mine.map((c, i) => drawing ? (
                            <button key={`${state.hand}-${c.rank}${c.suit}`} type="button" className={chosen.includes(i) ? "out" : ""} aria-pressed={chosen.includes(i)}
                                    aria-label={`Changer ${cardName(c)}`} disabled={!onPlay} onClick={() => toggle(i)}><CardImg card={c}/></button>
                        ) : <CardImg key={`${state.hand}-${c.rank}${c.suit}`} card={c} index={i} className={hot(c) ? "hot" : ""}/>)}
                    </div>
                    <p className="ptable-mine">
                        <span><FaCoins aria-hidden/> <strong>{fr(me.stack)}</strong></span>
                        {you === state.dealer && <i className="ptable-dealer" title="Tu es le donneur">D</i>}
                        {myHand && <span className="ptable-hand-name">{myHand}</span>}
                        {!myHand && me.last && <span>{me.last}</span>}
                    </p>
                    {myTurn && <Clock room={room} turn={`${state.hand}-${state.moves}`}/>}
                    {drawing ? (
                        <div className="ptable-choices">
                            <button type="button" className="multi-btn primary" disabled={!onPlay} onClick={draw}>
                                {chosen.length === 0 ? "Tout garder" : `Changer ${chosen.length} carte${chosen.length > 1 ? "s" : ""}`}
                            </button>
                        </div>
                    ) : myTurn ? <Bets key={`${state.hand}-${state.moves}`} state={state} seat={you} onPlay={onPlay}/>
                        : me.away && !state.over ? (
                            <div className="ptable-choices">
                                <button type="button" className="multi-btn primary" disabled={!onPlay} onClick={() => onPlay?.({type: "back"})}>Je suis là</button>
                            </div>
                        ) : null}
                    {!state.over && (leaving ? (
                        <div className="ptable-leave">
                            <span>Tu repars avec {fr(me.stack)} {state.real ? "crédits" : "jetons"}{me.dealt && !me.folded && !showdown && state.street !== "wait" && me.total > 0 && `, tes ${fr(me.total)} déjà misés restent au pot`}.</span>
                            <button type="button" className="salon-btn small primary" disabled={!onPlay} onClick={() => onPlay?.({type: "leave"})}>Quitter la table</button>
                            <button type="button" className="salon-btn small" onClick={() => setLeaving(false)}>Rester</button>
                        </div>
                    ) : <button type="button" className="ptable-quit" onClick={() => setLeaving(true)}>Quitter la table</button>)}
                </section>
            ) : <p className="ptable-watching">{me?.left ? "Tu as quitté la table, tu regardes la suite" : "Tu regardes la partie"}</p>}
        </div>
    );
}

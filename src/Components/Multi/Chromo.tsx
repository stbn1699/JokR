import "./Chromo.scss";
import {type CSSProperties, useEffect, useLayoutEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {chromoCanPlay, chromoCard, chromoHandPoints, type ChromoEvent, type ChromoView} from "../../../backend/src/utils/chromo.ts";
import type {RoomView} from "../../Services/multi.service.ts";
import {
    CHROMO_COLOR_NAMES, chromoBackUrl, chromoCardName, chromoCardUrl, chromoColorUrl, chromoSkin, type ChromoSkin,
} from "../../Services/chromoSkins.ts";
import {loadCardSamples} from "../../Services/cardSamples.ts";
import {sound} from "../../Services/sound.ts";
import Avatar from "../Avatar/Avatar.tsx";
import Sheet from "../Sheet/Sheet.tsx";
import {ChromoFx} from "./chromoFx.ts";

/**
 * Chromo dans un salon (règles : backend/src/utils/chromo.ts). Le plateau affiche lui-même les joueurs et le tour.
 * - En haut, les autres joueurs dans l'ordre du jeu : nombre de cartes, « Dernière carte ! », manches gagnées.
 * - Au milieu, la table, teintée de la couleur en cours : la pioche (la toucher pour piocher) et la défausse. Les flèches
 *   qui tournent autour montrent le sens du jeu.
 * - En bas, ma main en éventail, triée par couleur : les cartes qui se posent sont levées, un toucher les pose. Un Caméléon ouvre
 *   le choix de la couleur. Après une pioche : poser la carte piochée, ou « Garder ».
 * - `small` (écran de résultat) : les mains restées à la fin, avec leurs points.
 * Toutes les cartes sont des SVG du skin (voir chromoSkins.ts) ; pour l'instant le skin classique pour tous.
 * Animations (mélange, donne, cartes qui volent, avec leurs sons) : chromoFx.ts, pilotées par les nouveaux évènements.
 */

type Props = {
    state: ChromoView; onPlay?: (move: unknown) => void; small?: boolean; players: string[]; you: number; room?: RoomView;
    onSettled?: () => void;
};

function eventText(e: ChromoEvent | undefined, players: string[], you: number): string {
    if (!e) return "";
    const who = e.seat === you ? "Tu" : players[e.seat] ?? "?";
    const me = e.seat === you;
    switch (e.type) {
        case "start":
            return `Première carte : ${chromoCardName(e.card)}`;
        case "play": {
            const color = e.color !== null ? ` (couleur : ${CHROMO_COLOR_NAMES[e.color]})` : "";
            return `${who} ${me ? "poses" : "pose"} ${chromoCardName(e.card)}${color}`;
        }
        case "draw":
            return `${who} ${me ? "pioches" : "pioche"} ${e.count} carte${e.count > 1 ? "s" : ""}`;
        case "keep":
            return `${who} ${me ? "gardes" : "garde"} la carte piochée`;
        case "out":
            return me ? `Tu as ${e.count} cartes : tu es éliminé` : `${who} a ${e.count} cartes : éliminé`;
        case "reshuffle":
            return "La défausse est mélangée pour refaire la pioche";
    }
}

// Flèches du sens du jeu : réparties sur le tour de la table (rectangle arrondi, dans le repère du SVG) et animées en CSS
const ARROWS = 10;
const TRACK = {
    1: "M155 5 H255 A85 85 0 0 1 340 90 V120 A85 85 0 0 1 255 205 H95 A85 85 0 0 1 10 120 V90 A85 85 0 0 1 95 5 Z",
    [-1]: "M195 5 H95 A85 85 0 0 0 10 90 V120 A85 85 0 0 0 95 205 H255 A85 85 0 0 0 340 120 V90 A85 85 0 0 0 255 5 Z",
};

function ChromoTrack({dir}: { dir: 1 | -1 }) {
    return (
        <svg key={dir} className="chromo-track" viewBox="0 0 350 210" role="img"
             aria-label={dir === 1 ? "Le jeu tourne dans le sens des aiguilles d'une montre" : "Le jeu tourne dans l'autre sens"}>
            {Array.from({length: ARROWS}, (_, i) => (
                <path key={i} d="M-3 -4.5 L3 0 L-3 4.5" style={{offsetPath: `path("${TRACK[dir]}")`, "--at": i / ARROWS} as CSSProperties}/>
            ))}
        </svg>
    );
}

// éventail : angle entre deux cartes (degrés), et de combien une carte descend, en part de sa largeur
function fanStyle(i: number, count: number): CSSProperties {
    const step = Math.min(2.2, 18 / count);
    const d = i - (count - 1) / 2;
    const drop = d * d * step * Math.PI / 180 * 0.35 * Math.min(1, 7 / count);
    return {"--r": `${(d * step).toFixed(2)}deg`, "--drop": drop.toFixed(3)} as CSSProperties;
}

function ChromoCardImg({skin, card, className = "", style}: { skin: ChromoSkin; card: number | null; className?: string; style?: CSSProperties }) {
    return <img className={`chromo-card ${className}`} style={style} src={card === null ? chromoBackUrl(skin) : chromoCardUrl(skin, card)}
                alt={card === null ? "Carte cachée" : chromoCardName(card)} draggable={false}/>;
}

export default function ChromoBoard({state, onPlay, small = false, players, you, room, onSettled}: Props) {
    const skin = chromoSkin(null);
    const [picking, setPicking] = useState<number | null>(null);
    const last = state.events.at(-1);
    const over = state.winner !== null;

    // animations : chromoFx.ts. Effets de mise en page, pour cacher ce qui n'est pas encore « arrivé » avant l'affichage.
    const lastN = last?.n ?? 0;
    const rootRef = useRef<HTMLDivElement>(null);
    const fxRef = useRef<ChromoFx | null>(null);
    const seenRef = useRef<number | null>(null); // dernier évènement animé
    const handRef = useRef<number[]>([]); // ma main au dernier évènement
    useLayoutEffect(() => {
        if (small || !rootRef.current) return;
        const fx = new ChromoFx(rootRef.current, skin, you);
        fxRef.current = fx;
        return () => {
            fx.destroy();
            fxRef.current = null;
            seenRef.current = null;
        };
    }, [small, skin, you]);
    useLayoutEffect(() => {
        const fx = fxRef.current;
        if (!fx) return;
        const seen = seenRef.current;
        const before = handRef.current;
        seenRef.current = lastN;
        handRef.current = state.hand;
        let fresh = state.hand.filter(c => !before.includes(c)); // mes cartes arrivées, dans l'ordre de la pioche
        const table = {dir: state.dir, seats: state.counts.length, out: state.out, pending: state.pending};
        const take = (count: number) => {
            const cards = fresh.slice(0, count);
            fresh = fresh.slice(count);
            return cards;
        };
        if (seen === null || lastN < seen) {
            // arrivée sur le plateau, ou nouvelle partie : la donne, si la partie vient de commencer
            const start = state.events.find(e => e.type === "start");
            if (!start || lastN - start.n > 2 || state.winner !== null) return;
            const dealt = [...state.hand].sort((a, b) => a - b).slice(0, state.handSize);
            fx.deal(start.seat, state.counts.map(c => Math.min(c, state.handSize)), dealt, start.card);
            fresh = state.hand.filter(c => !dealt.includes(c));
            state.events.filter(e => e.n > start.n).forEach(e => fx.event(e, e.type === "draw" && e.seat === you ? take(e.count) : [], table));
            return;
        }
        state.events.filter(e => e.n > seen).forEach(e => fx.event(e, e.type === "draw" && e.seat === you ? take(e.count) : [], table));
        // seulement quand un nouvel évènement arrive
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lastN, small, you]);

    useEffect(loadCardSamples, []);
    // quelqu'un n'a plus qu'une carte : ça s'entend, une fois la carte posée
    const lonely = over ? 0 : state.counts.filter((c, seat) => c === 1 && !state.out.includes(seat)).length;
    const lonelyRef = useRef(lonely);
    useEffect(() => {
        const more = lonely > lonelyRef.current;
        lonelyRef.current = lonely;
        if (!more || small) return;
        const t = window.setTimeout(() => sound.game("chromoLast"), 850);
        return () => window.clearTimeout(t);
    }, [lonely, small]);
    // fin de partie, seulement si on l'a vue arriver
    const wasOver = useRef(over);
    const won = you < 0 || state.winner === you;
    useEffect(() => {
        const ends = over && !wasOver.current;
        wasOver.current = over;
        if (!ends || small) return;
        const t = window.setTimeout(() => won ? sound.play("victory") : sound.game("lose"), 1000);
        return () => window.clearTimeout(t);
    }, [over, small, won]);

    // partie finie : la dernière carte a le temps d'arriver avant l'écran de résultat
    useEffect(() => {
        if (!over || !onSettled) return;
        const t = window.setTimeout(onSettled, 2400);
        return () => window.clearTimeout(t);
    }, [over, onSettled]);

    if (small) return <ChromoFinal state={state} players={players} skin={skin}/>;

    const myTurn = !!onPlay && state.turn === you && !over;
    const rules = {discard: [state.top], color: state.color, pending: state.pending, pendingKind: state.pendingKind, stack: state.stack, stackSame: state.stackSame};
    const hand = [...state.hand].sort((a, b) => a - b);
    const playable = !myTurn ? [] : state.drawn !== null ? [state.drawn].filter(c => chromoCanPlay(rules, c)) : hand.filter(c => chromoCanPlay(rules, c));
    const name = (seat: number) => seat === you ? "Toi" : players[seat] ?? "?";
    const member = (seat: number) => room?.members.find(m => m.id === room.seats[seat]);

    const play = (card: number, el: Element) => {
        if (!onPlay || !playable.includes(card)) return;
        fxRef.current?.rememberPlayed(card, el);
        if (chromoCard(card).color === null) setPicking(card);
        else onPlay({play: card});
    };
    const draw = () => {
        if (myTurn && !state.hasDrawn) onPlay?.({draw: true});
    };

    const status = over ? (state.winner === you ? "Tu as gagné !" : `${name(state.winner!)} a gagné !`)
        : myTurn ? (state.pending > 0
                ? `Renvoie ${state.pendingKind === "plus2" ? (state.stackSame ? "un +2" : "un +2 ou un Caméléon +4") : "un Caméléon +4"}, ou pioche ${state.pending}`
                : state.drawn !== null ? "Pose la carte piochée, ou garde-la" : "À toi de jouer")
            : `Au tour de ${name(state.turn)}`;

    // les autres joueurs, dans l'ordre où ils jouent après moi
    const n = state.counts.length;
    const start = you >= 0 ? you : -1;
    const others = Array.from({length: n}, (_, k) => (start + 1 + k) % n).filter(seat => seat !== you);
    const halo = state.color === null ? "#f9fafb" : skin.colors[state.color]!;

    return (
        <div ref={rootRef} data-sound="off" className={`chromo ${myTurn ? "my-turn" : ""}`}>
            <ol className="chromo-seats" aria-label="Joueurs">
                {others.map(seat => {
                    const m = member(seat);
                    const count = state.counts[seat]!;
                    return (
                        <li key={seat} data-seat={seat} className={`chromo-seat ${state.turn === seat && !over ? "active" : ""} ${state.winner === seat ? "winner" : ""} ${state.out.includes(seat) ? "out" : ""}`}>
                            {m && <Avatar seed={m.avatar} fallback={m.name} size={2.6}/>}
                            <span className="chromo-seat-name">
                                <strong>{name(seat)}</strong>
                                {m?.bot && <small>robot</small>}
                                {m && !m.online && <small className="away">{m.replaced ? "un robot joue" : "hors ligne"}</small>}
                            </span>
                            <span className="chromo-seat-cards" aria-label={`${count} carte${count > 1 ? "s" : ""}`}>
                                <span className="chromo-mini-backs" aria-hidden>
                                    {Array.from({length: Math.min(count, 6)}, (_, i) => <ChromoCardImg key={i} skin={skin} card={null} className="mini"/>)}
                                </span>
                                <b>{state.out.includes(seat) ? "Éliminé" : state.limit === null ? count : `${count}/${state.limit}`}</b>
                            </span>
                            {room && m && <span className="chromo-seat-score" title="Manches gagnées">{room.scores[m.id] ?? 0}</span>}
                            {count === 1 && !over && <span className="chromo-last" role="status">Dernière carte !</span>}
                        </li>
                    );
                })}
            </ol>

            <div className="chromo-table" style={{"--halo": halo} as CSSProperties}>
                <ChromoTrack dir={state.dir}/>
                <button type="button" className={`chromo-deck ${myTurn && !state.hasDrawn ? "can" : ""}`} disabled={!myTurn || state.hasDrawn}
                        onClick={draw} aria-label={state.pending > 0 ? `Piocher ${state.pending} cartes` : "Piocher une carte"}>
                    <ChromoCardImg skin={skin} card={null}/>
                    <span className="chromo-deck-count">{state.deckCount}</span>
                </button>
                <div className={`chromo-discard ${state.discardCount > 2 ? "piled" : ""}`}>
                    {state.under !== null && <ChromoCardImg skin={skin} card={state.under} className="under"/>}
                    <ChromoCardImg key={state.discardCount} skin={skin} card={state.top} className="top"/>
                    {state.color !== null && chromoCard(state.top).color === null && (
                        <img className="chromo-chosen" src={chromoColorUrl(skin, state.color)} alt={`Couleur : ${CHROMO_COLOR_NAMES[state.color]}`}/>
                    )}
                    {state.pending > 0 && <span className="chromo-pending">+{state.pending}</span>}
                </div>
            </div>

            <p className={`chromo-status ${myTurn ? "mine" : ""}`} aria-live="polite">{status}</p>
            <p className="chromo-log">{eventText(last, players, you)}</p>

            {you >= 0 ? (
                <>
                    {state.out.includes(you) ? <p className="chromo-watching">Tu es éliminé, regarde la fin de la partie</p>
                        : state.limit !== null && <p className="chromo-limit">{hand.length} cartes, éliminé à {state.limit}</p>}
                    <div className="chromo-actions">
                        {myTurn && !state.hasDrawn && (
                            <button type="button" className="multi-btn" onClick={draw}>
                                {state.pending > 0 ? `Piocher ${state.pending}` : "Piocher"}
                            </button>
                        )}
                        {myTurn && state.drawn !== null && (
                            <button type="button" className="multi-btn" onClick={() => {
                                sound.game("cardSlide");
                                onPlay?.({keep: true});
                            }}>Garder</button>
                        )}
                    </div>
                    <div className="chromo-hand" role="group" aria-label={`Ta main : ${hand.length} carte${hand.length > 1 ? "s" : ""}`}
                         style={{"--cards": hand.length} as CSSProperties}>
                        {hand.map((card, i) => {
                            const can = playable.includes(card);
                            return (
                                <button key={card} type="button" data-card={card} style={fanStyle(i, hand.length)} className={`chromo-hand-card ${can ? "can" : myTurn ? "cannot" : ""} ${state.drawn === card ? "drawn" : ""}`}
                                        disabled={!can} onClick={e => play(card, e.currentTarget.querySelector(".chromo-card") ?? e.currentTarget)} aria-label={`Poser ${chromoCardName(card)}`}>
                                    <ChromoCardImg skin={skin} card={card}/>
                                </button>
                            );
                        })}
                    </div>
                </>
            ) : <p className="chromo-watching">Tu regardes la partie</p>}

            {picking !== null && createPortal(
                <Sheet label="Choisir la couleur" title="Quelle couleur ?" className="chromo-colors-veil" onClose={() => setPicking(null)}>
                    <div className="chromo-colors">
                        {CHROMO_COLOR_NAMES.map((colorName, color) => (
                            <button key={color} type="button" data-sound="off" onClick={() => {
                                onPlay?.({play: picking, color});
                                setPicking(null);
                            }}>
                                <img src={chromoColorUrl(skin, color)} alt=""/>
                                <span>{colorName}</span>
                            </button>
                        ))}
                    </div>
                </Sheet>,
                document.body,
            )}
        </div>
    );
}

// Écran de résultat : la main restée à chacun, et ses points
function ChromoFinal({state, players, skin}: { state: ChromoView; players: string[]; skin: ChromoSkin }) {
    const hands = state.revealed;
    if (!hands) return <ChromoCardImg skin={skin} card={state.top} className="chromo-final-top"/>;
    return (
        <ul className="chromo-final">
            {hands.map((hand, seat) => (
                <li key={seat} className={state.winner === seat ? "winner" : ""}>
                    <span className="chromo-final-name">{players[seat] ?? "?"}{!state.out.includes(seat) && <small>{chromoHandPoints(hand)} pts</small>}</span>
                    <span className="chromo-final-cards">
                        {state.out.includes(seat) ? <em>Éliminé</em> : hand.length === 0 ? <em>Plus de carte</em>
                            : [...hand].sort((a, b) => a - b).map(card => <ChromoCardImg key={card} skin={skin} card={card} className="mini"/>)}
                    </span>
                </li>
            ))}
        </ul>
    );
}

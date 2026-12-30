/**
 * Récap de l'année (/recap) : l'année du joueur en cartes à jouer, retournées une par une ; la dernière est son Joker.
 * - Plein écran (header et barre du bas cachés, voir useGameFocus), pensé pour une main : gros bouton en bas, carte à
 *   glisser, ou à toucher (à gauche : carte d'avant). Au clavier : flèches, et Échap pour quitter
 * - Rien ne défile tout seul ; la croix ou le bouton retour du téléphone quitte le récap
 * - Dernière carte : le cadeau (une seule fois), puis le partage de son Joker en image
 * - Ouvert le 1er janvier à minuit ; avant, seuls les administrateurs le voient, avec les chiffres du moment
 * Les chiffres s'arrêtent au 31 décembre (voir backend/src/utils/recap.ts).
 */

import "./Recap.scss";
import {type PointerEvent, type Ref, useCallback, useEffect, useMemo, useRef, useState} from "react";
import {Link, useLocation, useNavigate} from "react-router-dom";
import {FaArrowLeft, FaGift, FaShareAlt, FaTimes} from "react-icons/fa";
import {type Recap, RECAP_YEAR} from "../../../backend/src/utils/recap.ts";
import {useAuth} from "../../Context/authContext.ts";
import {ApiError} from "../../api/api.ts";
import {recapService, useRecapStatus} from "../../Services/recap.service.ts";
import {useGameFocus} from "../../Services/gameFocus.ts";
import {sound} from "../../Services/sound.ts";
import Loader from "../Loader/Loader.tsx";
import {type RecapCard, recapCards} from "./recapCards.tsx";
import {fr} from "./recapText.ts";
import ShareJoker from "./ShareJoker.tsx";

const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
// Durée d'une carte retournée (la même que dans Recap.scss)
const FLIP_MS = 320;
// Glissement minimum pour changer de carte, et mouvement en dessous duquel c'est un simple toucher
const SWIPE_PX = 45;
const TAP_PX = 8;

export default function RecapPage() {
    const {isLoggedIn, username, avatar} = useAuth();
    const [recap, setRecap] = useState<Recap | null>(null);
    const [error, setError] = useState<string | null>(null);
    const leave = useLeave();
    useGameFocus(true);

    useEffect(() => {
        if (!isLoggedIn) return;
        const controller = new AbortController();
        recapService.get(controller.signal).then(setRecap).catch((err: unknown) => {
            if (!controller.signal.aborted) setError(err instanceof ApiError ? err.message : "Ton récap n'a pas pu être chargé.");
        });
        return () => controller.abort();
    }, [isLoggedIn]);

    if (isLoggedIn && recap) return <Deck recap={recap} name={username ?? recap.username} avatar={avatar} onLeave={leave}/>;
    return (
        <main className="recap recap-message">
            {!isLoggedIn ? (
                <>
                    <h1>Ton récap {RECAP_YEAR}</h1>
                    <p>Connecte-toi pour retourner tes cartes.</p>
                    <Link to="/login" className="recap-main">Se connecter</Link>
                </>
            ) : error ? <p role="alert">{error}</p> : <Loader/>}
            {(!isLoggedIn || error) && <button type="button" className="recap-quit" onClick={leave}>Retour aux jeux</button>}
        </main>
    );
}

// Quitter : la page d'où l'on vient, ou l'accueil si le récap est la première page ouverte (notification, lien)
function useLeave() {
    const navigate = useNavigate();
    const {key} = useLocation();
    return useCallback(() => void (key === "default" ? navigate("/") : navigate(-1)), [key, navigate]);
}

type Turn = { index: number; leaving: number | null; direction: 1 | -1 };

function Deck({recap, name, avatar, onLeave}: { recap: Recap; name: string; avatar: string | null; onLeave: () => void }) {
    const {adminMode, refresh} = useAuth();
    const status = useRecapStatus(true);
    const cards = useMemo(() => recapCards(recap, name, avatar), [recap, name, avatar]);
    const [{index, leaving, direction}, setTurn] = useState<Turn>({index: 0, leaving: null, direction: 1});
    const [sharing, setSharing] = useState(false);
    const [claiming, setClaiming] = useState(false);
    const [note, setNote] = useState<string | null>(null);
    const cardRef = useRef<HTMLElement>(null);
    const drag = useRef<{ x: number; y: number } | null>(null);
    const last = index === cards.length - 1;

    const turn = useCallback((step: 1 | -1) => {
        const next = index + step;
        if (next < 0 || next >= cards.length) return;
        setTurn({index: next, leaving: index, direction: step});
        if (cards[next]!.kind === "joker") sound.play("reward");
        else sound.play("tap");
        // (Android ; refusé par le navigateur tant qu'on n'a pas touché l'écran)
        if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
    }, [index, cards]);

    // La carte partie est retirée après son mouvement (minuteur : un onglet caché gèle les animations, pas les minuteurs)
    useEffect(() => {
        if (leaving === null) return;
        const timer = window.setTimeout(() => setTurn(t => ({...t, leaving: null})), FLIP_MS);
        return () => window.clearTimeout(timer);
    }, [leaving, index]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                if (sharing) setSharing(false);
                else onLeave();
            }
            if (sharing) return;
            if (e.key === "ArrowRight") turn(1);
            if (e.key === "ArrowLeft") turn(-1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [turn, sharing, onLeave]);

    // La carte suit le doigt ; lâchée assez loin, elle part (à gauche : suivante, à droite : précédente)
    const place = (dx: number) => {
        if (cardRef.current) cardRef.current.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 25}deg)` : "";
    };
    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
        if (!e.isPrimary || e.button !== 0) return;
        drag.current = {x: e.clientX, y: e.clientY};
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
        if (drag.current) place(e.clientX - drag.current.x);
    };
    const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
        const from = drag.current;
        drag.current = null;
        if (!from) return;
        place(0);
        const dx = e.clientX - from.x;
        if (Math.abs(dx) >= SWIPE_PX) return turn(dx < 0 ? 1 : -1);
        if (Math.abs(dx) > TAP_PX || Math.abs(e.clientY - from.y) > TAP_PX) return;
        const box = e.currentTarget.getBoundingClientRect();
        turn(e.clientX < box.left + box.width * 0.28 ? -1 : 1);
    };

    const gift = status?.open && status.eligible && !status.gift.claimed && !adminMode ? status.gift : null;
    const claim = async () => {
        if (!gift) return;
        setClaiming(true);
        try {
            await recapService.claimGift();
            sound.play("coin");
            setNote(`+${fr(gift.credits)} crédits. Bonne année ${RECAP_YEAR + 1} !`);
            await refresh();
        } catch (err) {
            setNote((err as Error).message);
        } finally {
            setClaiming(false);
        }
    };

    const card = cards[index]!;
    const remaining = cards.length - 1 - index;
    return (
        <main className="recap" aria-label={`Récap ${recap.year}`}>
            <div className="recap-top">
                <div className="recap-steps" role="img" aria-label={`Carte ${index + 1} sur ${cards.length}`}>
                    {cards.map((c, i) => <i key={c.id} className={i <= index ? "done" : ""}/>)}
                </div>
                <button type="button" className="recap-close" aria-label="Quitter le récap" onClick={onLeave}><FaTimes aria-hidden/></button>
            </div>

            <div className="recap-deck" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
                 onPointerCancel={() => {
                     drag.current = null;
                     place(0);
                 }}>
                {remaining > 1 && <div className="recap-card under second" aria-hidden/>}
                {remaining > 0 && <div className="recap-card under" aria-hidden/>}
                <CardView key={card.id} card={card} index={index} className={leaving === null ? "" : direction > 0 ? "from-deck" : "from-left"}
                          cardRef={cardRef}/>
                {leaving !== null && direction > 0 && <CardView key={`${cards[leaving]!.id}-leaving`} card={cards[leaving]!} index={leaving} className="to-left"/>}
            </div>

            <p className="recap-note" role="status">{note ?? (status?.preview ? "Aperçu administrateur : chiffres du moment" : "")}</p>
            <div className="recap-actions">
                <button type="button" className="recap-back" aria-label="Carte précédente" disabled={index === 0} onClick={() => turn(-1)}>
                    <FaArrowLeft aria-hidden/>
                </button>
                {!last ? (
                    <button type="button" className="recap-main" onClick={() => turn(1)}>{index === 0 ? "Prendre une carte" : "Carte suivante"}</button>
                ) : card.kind !== "joker" ? (
                    <Link to="/" className="recap-main">Jouer ma première grille</Link>
                ) : gift ? (
                    <button type="button" className="recap-main gift" disabled={claiming} onClick={() => void claim()}>
                        <FaGift aria-hidden/> Prendre mes {fr(gift.credits)} crédits
                    </button>
                ) : (
                    <button type="button" className="recap-main" onClick={() => setSharing(true)}><FaShareAlt aria-hidden/> Partager mon Joker</button>
                )}
            </div>

            {sharing && <ShareJoker recap={recap} name={name} onClose={() => setSharing(false)}/>}
        </main>
    );
}

function CardView({card, index, className, cardRef}: { card: RecapCard; index: number; className: string; cardRef?: Ref<HTMLElement> }) {
    const leaving = !cardRef;
    const corner = card.kind === "joker" ? "JOKER" : card.suit && <>{RANKS[index - 1]}<b>{`${card.suit}\uFE0E`}</b></>;
    const red = card.suit === "♥" || card.suit === "♦";
    return (
        // la position suivie au doigt (transform) est sur l'enveloppe, l'animation sur la carte : elles ne se gênent pas
        <article className="recap-card-move" ref={cardRef} aria-hidden={leaving || undefined} aria-live={leaving ? undefined : "polite"}>
            <div className={`recap-card ${card.kind} ${red ? "red" : ""} ${className}`}>
                {corner && <span className="recap-corner" aria-hidden>{corner}</span>}
                {card.content}
                {corner && <span className="recap-corner bottom" aria-hidden>{corner}</span>}
            </div>
        </article>
    );
}

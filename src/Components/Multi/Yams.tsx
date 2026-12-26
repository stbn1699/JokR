import {sound} from "../../Services/sound.ts";
import "../Dice/DiceTable3D.scss";
import {type CSSProperties, lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore} from "react";
import {createPortal} from "react-dom";
import {FaListOl} from "react-icons/fa";
import {loadPencilSamples} from "../../Services/pencilSamples.ts";
import Avatar from "../Avatar/Avatar.tsx";
import Sheet from "../Sheet/Sheet.tsx";
import {
    YAMS_BONUS_AT, YAMS_UPPER, type YamsCategory, yamsOpen, yamsPoints, yamsRanks, yamsSeatTotal, type YamsState, yamsUpper,
} from "../../../backend/src/utils/yams.ts";
import type {RoomView} from "../../Services/multi.service.ts";
import {diceSkin} from "../../Services/diceSkins.ts";
import {useMyStyle} from "../../Services/gameStyles.ts";
import {feltVars, yamsFelt} from "../../Services/yamsFelts.ts";

// la 3D (three.js) n'est chargée qu'en ouvrant un Yams
const DiceTable3D = lazy(() => import("../Dice/DiceTable3D.tsx"));

/**
 * Yams dans un salon : les 5 dés en 3D sur leur tapis, le bouton de lancer, et la feuille de score de tous les joueurs
 * (une colonne chacun, celle du joueur dont c'est le tour en surbrillance).
 * - À son tour (`onPlay`) : lancer, cliquer sur les dés à garder entre deux lancers (tout le monde voit les dés
 *   gardés), puis cliquer sur une case vide de sa colonne : les cases montrent les points qu'elles rapporteraient.
 * - Les dés sont lancés pour de vrai (physique simulée par le serveur) et tombent en 3D sur un tapis vu de dessus
 *   (voir DiceTable3D) ; les dés gardés se rangent en bas du tapis.
 * - Tant que les dés roulent, leurs valeurs restent cachées : pas de points dans la feuille, rien à garder ni à
 *   inscrire, pas de relance.
 * - La feuille est en papier : une case inscrite s'écrit au crayon, et le bonus s'encadre une fois gagné.
 * - Une belle combinaison (petite suite et mieux) est annoncée sur le tapis quand les dés s'arrêtent.
 * - `onSettled` : appelé quand la partie est finie et que la dernière case s'est vue (voir WAITS_END).
 * - Les dés sont ceux du joueur dont c'est le tour (achetés dans la boutique, `room`).
 * - `small` : feuille seule, en lecture (écran de résultat).
 * - Téléphone (PHONE_QUERY) : la feuille ne tient pas sous les dés ; elle monte du bas de l'écran avec le bouton
 *   « Feuille », et toute seule quand le dernier lancer du tour s'est arrêté. Inscrire une case la referme.
 */

const PHONE_QUERY = "(max-width: 600px)";
const subscribePhone = (onChange: () => void) => {
    const query = window.matchMedia(PHONE_QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
};
const usePhone = () => useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE_QUERY).matches, () => false);

const LABELS: Record<YamsCategory, string> = {
    ones: "1", twos: "2", threes: "3", fours: "4", fives: "5", sixes: "6",
    brelan: "Brelan", carre: "Carré", full: "Full", petite: "Petite suite", grande: "Grande suite", yams: "Yams", chance: "Chance",
};

const HINTS: Partial<Record<YamsCategory, string>> = {
    brelan: "3 dés identiques : somme des dés", carre: "4 dés identiques : somme des dés", full: "3 + 2 identiques : 25",
    petite: "4 dés qui se suivent : 30", grande: "5 dés qui se suivent : 40", yams: "5 dés identiques : 50", chance: "Somme des dés",
};

// rappel écrit sous le nom de la case (la règle complète est dans HINTS)
const NOTES: Partial<Record<YamsCategory, string>> = {
    brelan: "3 pareils", carre: "4 pareils", full: "3 + 2", petite: "4 à la suite", grande: "5 à la suite", yams: "5 pareils", chance: "la somme",
};

// combinaisons annoncées sur le tapis, de la plus belle à la plus simple, et force de l'annonce (1 à 3)
const COMBOS: [YamsCategory, number][] = [["yams", 3], ["grande", 2], ["carre", 2], ["full", 1], ["petite", 1]];
// temps laissé pour voir la dernière case avant l'écran de résultat
const END_MS = 2400;

// points d'une face, sur une grille 3 × 3
const PIPS = [[4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

function MiniDie({value}: { value: number }) {
    return (
        <svg viewBox="0 0 30 30" className="yams-mini-die" role="img" aria-label={String(value)}>
            <rect x="1.5" y="1.5" width="27" height="27" rx="6.5"/>
            {PIPS[value - 1]!.map(p => <circle key={p} cx={8 + (p % 3) * 7} cy={8 + Math.floor(p / 3) * 7} r="2.5"/>)}
        </svg>
    );
}

type YamsBoardProps = {
    state: YamsState; onPlay?: (move: unknown) => void; small?: boolean; players: string[]; you: number; room?: RoomView; onSettled?: () => void;
};

export default function YamsBoard({state, onPlay, small = false, players, you, room, onSettled}: YamsBoardProps) {
    // dernier lancer fini de rouler (les dés sont arrêtés)
    const [settled, setSettled] = useState<number | null>(null);
    const rolling = !!state.throw && state.throw.id !== settled;
    const {rules} = state;
    // belle combinaison, une fois les dés arrêtés (les autres sons des dés : DiceTable3D)
    const throwId = state.throw?.id ?? null;
    const combo = throwId === null || rolling || small ? undefined
        : COMBOS.find(([c]) => rules.categories.includes(c) && yamsPoints(state.dice, c) > 0);
    const comboRank = combo?.[1];
    useEffect(() => {
        if (comboRank) sound.game("combo", comboRank);
    }, [throwId, comboRank]);
    const rolled = state.rollsLeft < rules.rolls;
    const canKeep = !!onPlay && rolled && state.rollsLeft > 0 && !rolling;
    const canScore = !!onPlay && rolled && !rolling;
    const upper = rules.categories.filter(c => YAMS_UPPER.includes(c));
    const lower = rules.categories.filter(c => !YAMS_UPPER.includes(c));
    // cases que le joueur dont c'est le tour peut remplir (ordre imposé : une seule)
    const open = state.over ? [] : yamsOpen(state, state.turn);
    const skin = diceSkin(room?.members.find(m => m.id === room.seats[state.turn])?.dice);
    // mon tapis (chacun voit le sien)
    const felt = yamsFelt(useMyStyle("yams-felt"));
    const phone = usePhone() && !small;
    // la feuille ouverte appartient à un tour (`turnKey`) : une case inscrite, le tour passe et elle se referme
    const turnKey = `${state.turn}:${state.last?.seat ?? ""}:${state.last?.category ?? ""}`;
    const [openFor, setOpenFor] = useState<string | null>(null);
    const sheetOpen = openFor === turnKey;
    const setSheetOpen = (open: boolean) => setOpenFor(open ? turnKey : null);
    // téléphone : le dernier lancer s'arrête, il ne reste qu'à inscrire → la feuille s'ouvre (une fois par tour)
    const lastSettled = phone && !!onPlay && rolled && state.rollsLeft === 0 && !rolling;
    const [autoFor, setAutoFor] = useState<string | null>(null);
    if (lastSettled && autoFor !== turnKey) {
        setAutoFor(turnKey);
        setOpenFor(turnKey);
    }

    useSheetSounds(state, turnKey, small, you);
    useEnd(state.over, onSettled);

    const noRoll = rules.order === 0 ? "Plus de lancer : choisis une case de ta colonne." : "Plus de lancer : inscris tes dés dans la case qui vient.";

    const column = (seat: number) => !small && !state.over && seat === state.turn ? "turn" : "";
    const seated = (seat: number) => room?.members.find(m => m.id === room.seats[seat]);

    const cell = (seat: number, c: YamsCategory) => {
        const value = state.sheets[seat]![c];
        const isLast = state.last?.seat === seat && state.last.category === c;
        if (value !== null) return <td key={seat} className={`${column(seat)} ${isLast ? "last" : ""} ${value === 0 ? "none" : ""}`}><span>{value}</span></td>;
        if (canScore && seat === state.turn && open.includes(c)) {
            const points = yamsPoints(state.dice, c);
            return (
                <td key={seat} className={`${column(seat)} pick`}>
                    <button type="button" data-sound="off" className={points === 0 ? "zero" : ""} title={`Inscrire ${points} en ${LABELS[c]}`}
                            onClick={() => {
                                setSheetOpen(false);
                                onPlay?.({score: c});
                            }}>{points}</button>
                </td>
            );
        }
        // ordre imposé : la case à remplir est repérée avant même de lancer
        return <td key={seat} className={`${column(seat)} ${rules.order !== 0 && seat === state.turn && open.includes(c) ? "next" : ""}`}/>;
    };

    const row = (c: YamsCategory) => (
        <tr key={c}>
            <th scope="row" title={HINTS[c]}>
                {YAMS_UPPER.includes(c) ? <MiniDie value={YAMS_UPPER.indexOf(c) + 1}/> : <>{LABELS[c]}{!small && <small>{NOTES[c]}</small>}</>}
            </th>
            {players.map((_, seat) => cell(seat, c))}
        </tr>
    );

    const sheet = (
        <table className={`yams-sheet ${small ? "small" : ""} ${players.length > 3 ? "many" : ""}`} style={{"--players": players.length} as CSSProperties}>
            <thead>
            <tr>
                <th/>
                {players.map((name, seat) => (
                    <th key={seat} scope="col" title={name} className={`${column(seat)} ${seat === you ? "me" : ""}`}>
                        {!small && <Avatar seed={seated(seat)?.avatar} fallback={name} size={1.7}/>}
                        <span>{name}</span>
                    </th>
                ))}
            </tr>
            </thead>
            <tbody>
            {upper.map(row)}
            {rules.bonus > 0 && <tr className="sub">
                <th scope="row" title={`${rules.bonus} points de bonus à partir de ${YAMS_BONUS_AT}`}>Bonus ({YAMS_BONUS_AT})</th>
                {players.map((_, seat) => {
                    const upper = yamsUpper(state.sheets[seat]!);
                    const won = upper >= YAMS_BONUS_AT;
                    return (
                        <td key={seat} className={`${column(seat)} ${won ? "won" : ""}`}>
                            {won ? `+${rules.bonus}` : `${upper}/${YAMS_BONUS_AT}`}
                            {!won && <i style={{width: `${upper / YAMS_BONUS_AT * 100}%`}}/>}
                        </td>
                    );
                })}
            </tr>}
            {lower.map(row)}
            {rules.extra > 0 && <tr className="sub">
                <th scope="row" title={`${rules.extra} points par Yams après le premier`}>Yams en plus</th>
                {players.map((_, seat) => <td key={seat} className={column(seat)}>{state.extras[seat] ? `+${state.extras[seat]! * rules.extra}` : ""}</td>)}
            </tr>}
            <tr className="total">
                <th scope="row">Total</th>
                {players.map((_, seat) => <td key={seat} className={column(seat)}>{yamsSeatTotal(state, seat)}</td>)}
            </tr>
            </tbody>
        </table>
    );

    if (small) return sheet;

    return (
        <div className="yams">
            <div className="yams-table">
                <div className="yams-felt">
                    <Suspense fallback={<div className="dice-table" style={feltVars(felt)}><div className="dice-felt"/></div>}>
                        <DiceTable3D dice={state.dice} kept={state.kept} throw={state.throw} poses={state.poses} skin={skin} felt={felt}
                                 onToggle={canKeep ? i => onPlay?.({keep: i}) : undefined} onSettled={setSettled}
                                 empty={onPlay ? "Lance les dés" : `${players[state.turn] ?? "?"} va lancer les dés`}/>
                    </Suspense>
                    {combo && <p key={throwId} className={`yams-combo rank-${combo[1]}`} role="status">{LABELS[combo[0]]} !</p>}
                </div>
                <p className="yams-rolls" aria-label={`${state.rollsLeft} lancer${state.rollsLeft > 1 ? "s" : ""} restant${state.rollsLeft > 1 ? "s" : ""}`}>
                    {Array.from({length: rules.rolls}, (_, i) => <span key={i} className={i < state.rollsLeft ? "left" : ""}/>)}
                    <small>Dés {skin.name.toLowerCase()}</small>
                </p>
                <div className="yams-actions">
                    <button type="button" className="multi-btn primary big yams-roll" data-sound="off" disabled={!onPlay || state.rollsLeft === 0 || rolling}
                            onClick={() => onPlay?.({roll: true})}>
                        {rolled ? `Relancer (${state.rollsLeft})` : "Lancer les dés"}
                    </button>
                    {phone && (
                        <button type="button" className={`multi-btn big yams-sheet-btn ${canScore ? "ready" : ""}`} onClick={() => setSheetOpen(true)}>
                            <FaListOl aria-hidden/> Feuille
                        </button>
                    )}
                </div>
                {onPlay && (
                    <p className="morpion-hint">
                        {rolling ? "Les dés roulent…" : !rolled ? "Lance les dés pour commencer ton tour."
                            : phone ? (state.rollsLeft > 0 ? "Touche les dés à garder et relance, ou ouvre la feuille pour inscrire."
                                    : noRoll)
                                : state.rollsLeft > 0 ? "Clique sur les dés à garder, relance, ou choisis une case de ta colonne."
                                    : noRoll}
                    </p>
                )}
            </div>
            {!phone && <div className="yams-sheet-wrap">{sheet}</div>}
            {phone && sheetOpen && createPortal(
                <Sheet label="Feuille de score" title="Feuille de score" className="yams-sheet-veil" onClose={() => setSheetOpen(false)}>
                    {canScore && <p className="yams-sheet-hint">Touche une case de ta colonne pour l'inscrire.</p>}
                    <div className="yams-sheet-wrap">{sheet}</div>
                </Sheet>,
                document.body,
            )}
        </div>
    );
}

// Sons de la feuille et de la partie : dé gardé, case remplie, bonus gagné, fin de partie
function useSheetSounds(state: YamsState, turnKey: string, small: boolean, you: number) {
    useEffect(loadPencilSamples, []);
    const kept = state.kept.filter(Boolean).length;
    const seen = useRef({kept, rolls: state.rolls, turnKey});
    useEffect(() => {
        const before = seen.current;
        seen.current = {kept, rolls: state.rolls, turnKey};
        if (small) return;
        if (before.turnKey === turnKey) {
            if (before.kept !== kept && before.rolls === state.rolls) sound.game("dieKeep");
            return;
        }
        if (!state.last) return;
        const {seat, category} = state.last, sheet = state.sheets[seat]!, points = sheet[category] ?? 0;
        sound.game("score", points);
        const upper = yamsUpper(sheet);
        if (state.rules.bonus > 0 && YAMS_UPPER.includes(category) && upper >= YAMS_BONUS_AT && upper - points < YAMS_BONUS_AT) sound.game("bonus");
        if (!state.over) return;
        const won = you < 0 || yamsRanks(state)?.[you] === 1;
        const timer = window.setTimeout(() => won ? sound.play("victory") : sound.game("lose"), 900);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- `turnKey` et `kept` résument ce qui sonne
    }, [turnKey, kept, state.rolls]);
}

// Partie finie : l'écran de résultat attend que la dernière case soit vue (tout de suite si la partie a été interrompue)
function useEnd(over: boolean, onSettled: (() => void) | undefined) {
    const settled = useRef(onSettled);
    useEffect(() => {
        settled.current = onSettled;
    }, [onSettled]);
    const waiting = onSettled !== undefined;
    useEffect(() => {
        if (!waiting) return;
        const timer = window.setTimeout(() => settled.current?.(), over ? END_MS : 0);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- compté depuis la fin de la partie
    }, [waiting]);
}

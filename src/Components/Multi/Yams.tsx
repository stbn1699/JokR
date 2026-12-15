import {sound} from "../../Services/sound.ts";
import "../Dice/DiceTable3D.scss";
import {lazy, Suspense, useEffect, useState} from "react";
import {
    YAMS_BONUS, YAMS_BONUS_AT, YAMS_CATEGORIES, YAMS_ROLLS, YAMS_UPPER, type YamsCategory, yamsPoints, type YamsState,
    yamsTotal, yamsUpper,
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
 * - Les dés sont ceux du joueur dont c'est le tour (achetés dans la boutique, `room`).
 * - `small` : feuille seule, en lecture (écran de résultat).
 */

const LABELS: Record<YamsCategory, string> = {
    ones: "1", twos: "2", threes: "3", fours: "4", fives: "5", sixes: "6",
    brelan: "Brelan", carre: "Carré", full: "Full", petite: "Petite suite", grande: "Grande suite", yams: "Yams", chance: "Chance",
};

const HINTS: Partial<Record<YamsCategory, string>> = {
    brelan: "3 dés identiques : somme des dés", carre: "4 dés identiques : somme des dés", full: "3 + 2 identiques : 25",
    petite: "4 dés qui se suivent : 30", grande: "5 dés qui se suivent : 40", yams: "5 dés identiques : 50", chance: "Somme des dés",
};

type YamsBoardProps = { state: YamsState; onPlay?: (move: unknown) => void; small?: boolean; players: string[]; you: number; room?: RoomView };

export default function YamsBoard({state, onPlay, small = false, players, you, room}: YamsBoardProps) {
    // dernier lancer fini de rouler (les dés sont arrêtés)
    const [settled, setSettled] = useState<number | null>(null);
    const rolling = !!state.throw && state.throw.id !== settled;
    // un nouveau lancer : les dés roulent
    const throwId = state.throw?.id ?? null;
    useEffect(() => {
        if (throwId !== null && !small) sound.game("dice");
    }, [throwId, small]);
    const rolled = state.rollsLeft < YAMS_ROLLS;
    const canKeep = !!onPlay && rolled && state.rollsLeft > 0 && !rolling;
    const canScore = !!onPlay && rolled && !rolling;
    const lower = YAMS_CATEGORIES.filter(c => !YAMS_UPPER.includes(c));
    const skin = diceSkin(room?.members.find(m => m.id === room.seats[state.turn])?.dice);
    // mon tapis (chacun voit le sien)
    const felt = yamsFelt(useMyStyle("yams-felt"));

    const cell = (seat: number, c: YamsCategory) => {
        const value = state.sheets[seat]![c];
        const isLast = state.last?.seat === seat && state.last.category === c;
        if (value !== null) return <td key={seat} className={isLast ? "last" : ""}>{value}</td>;
        if (canScore && seat === state.turn) {
            const points = yamsPoints(state.dice, c);
            return (
                <td key={seat} className="pick">
                    <button type="button" className={points === 0 ? "zero" : ""} title={`Inscrire ${points} en ${LABELS[c]}`}
                            onClick={() => onPlay?.({score: c})}>{points}</button>
                </td>
            );
        }
        return <td key={seat}/>;
    };

    const row = (c: YamsCategory) => (
        <tr key={c}>
            <th scope="row" title={HINTS[c]}>{LABELS[c]}</th>
            {players.map((_, seat) => cell(seat, c))}
        </tr>
    );

    const sheet = (
        <table className={`yams-sheet ${small ? "small" : ""}`}>
            <thead>
            <tr>
                <th/>
                {players.map((name, seat) => (
                    <th key={seat} scope="col" className={`${!small && seat === state.turn ? "turn" : ""} ${seat === you ? "me" : ""}`}>{name}</th>
                ))}
            </tr>
            </thead>
            <tbody>
            {YAMS_UPPER.map(row)}
            <tr className="sub">
                <th scope="row" title={`${YAMS_BONUS} points de bonus à partir de ${YAMS_BONUS_AT}`}>Bonus ({YAMS_BONUS_AT})</th>
                {players.map((_, seat) => {
                    const upper = yamsUpper(state.sheets[seat]!);
                    return <td key={seat}>{upper >= YAMS_BONUS_AT ? `+${YAMS_BONUS}` : `${upper}/${YAMS_BONUS_AT}`}</td>;
                })}
            </tr>
            {lower.map(row)}
            <tr className="total">
                <th scope="row">Total</th>
                {players.map((_, seat) => <td key={seat}>{yamsTotal(state.sheets[seat]!)}</td>)}
            </tr>
            </tbody>
        </table>
    );

    if (small) return sheet;

    return (
        <div className="yams">
            <div className="yams-table">
                <Suspense fallback={<div className="dice-table" style={feltVars(felt)}><div className="dice-felt"/></div>}>
                    <DiceTable3D dice={state.dice} kept={state.kept} throw={state.throw} poses={state.poses} skin={skin} felt={felt}
                                 onToggle={canKeep ? i => onPlay?.({keep: i}) : undefined} onSettled={setSettled}
                                 empty={onPlay ? "Lance les dés" : `${players[state.turn] ?? "?"} va lancer les dés`}/>
                </Suspense>
                <p className="yams-rolls" aria-label={`${state.rollsLeft} lancer${state.rollsLeft > 1 ? "s" : ""} restant${state.rollsLeft > 1 ? "s" : ""}`}>
                    {Array.from({length: YAMS_ROLLS}, (_, i) => <span key={i} className={i < state.rollsLeft ? "left" : ""}/>)}
                    <small>Dés {skin.name.toLowerCase()}</small>
                </p>
                <button type="button" className="multi-btn primary big yams-roll" disabled={!onPlay || state.rollsLeft === 0 || rolling}
                        onClick={() => onPlay?.({roll: true})}>
                    {rolled ? `Relancer (${state.rollsLeft})` : "Lancer les dés"}
                </button>
                {onPlay && (
                    <p className="morpion-hint">
                        {rolling ? "Les dés roulent…" : !rolled ? "Lance les dés pour commencer ton tour."
                            : state.rollsLeft > 0 ? "Clique sur les dés à garder, relance, ou choisis une case de ta colonne."
                                : "Plus de lancer : choisis une case de ta colonne."}
                    </p>
                )}
            </div>
            <div className="yams-sheet-wrap">{sheet}</div>
        </div>
    );
}

import {FaDiceD6} from "react-icons/fa";
import {
    YAMS_BONUS, YAMS_BONUS_AT, YAMS_CATEGORIES, YAMS_ROLLS, YAMS_UPPER, type YamsCategory, yamsPoints, type YamsState,
    yamsTotal, yamsUpper,
} from "../../../backend/src/utils/yams.ts";

/**
 * Yams dans un salon : les 5 dés, le bouton de lancer, et la feuille de score de tous les joueurs (une colonne chacun,
 * celle du joueur dont c'est le tour en surbrillance).
 * - À son tour (`onPlay`) : lancer, cliquer sur les dés à garder entre deux lancers (tout le monde voit les dés
 *   gardés), puis cliquer sur une case vide de sa colonne : les cases montrent les points qu'elles rapporteraient.
 * - Les dés relancés roulent (animation relancée à chaque lancer, clé `rolls`).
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

// points des faces d'un dé, sur une grille 3 × 3 (0 à 8)
const PIPS: Record<number, number[]> = {1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]};

function Die({value}: { value: number }) {
    return (
        <svg viewBox="0 0 100 100" className="yams-die-face" aria-hidden>
            <rect x="4" y="4" width="92" height="92" rx="18"/>
            {(PIPS[value] ?? []).map(p => <circle key={p} cx={25 + 25 * (p % 3)} cy={25 + 25 * Math.floor(p / 3)} r="9"/>)}
        </svg>
    );
}

type YamsBoardProps = { state: YamsState; onPlay?: (move: unknown) => void; small?: boolean; players: string[]; you: number };

export default function YamsBoard({state, onPlay, small = false, players, you}: YamsBoardProps) {
    const rolled = state.rollsLeft < YAMS_ROLLS;
    const canKeep = !!onPlay && rolled && state.rollsLeft > 0;
    const canScore = !!onPlay && rolled;
    const lower = YAMS_CATEGORIES.filter(c => !YAMS_UPPER.includes(c));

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
                <div className="yams-dice" aria-label="Dés">
                    {state.dice.map((d, i) => (
                        <button key={`${i}-${state.kept[i] ? "k" : state.rolls}`} type="button" disabled={!canKeep}
                                className={`yams-die ${d === 0 ? "blank" : ""} ${state.kept[i] ? "kept" : ""} ${canKeep ? "playable" : ""}`}
                                aria-pressed={state.kept[i]} aria-label={d === 0 ? "Dé pas encore lancé" : `Dé ${d}${state.kept[i] ? ", gardé" : ""}`}
                                onClick={() => onPlay?.({keep: i})}>
                            {d === 0 ? <FaDiceD6 aria-hidden/> : <Die value={d}/>}
                            {state.kept[i] && <span className="yams-kept">gardé</span>}
                        </button>
                    ))}
                </div>
                <button type="button" className="multi-btn primary big" disabled={!onPlay || state.rollsLeft === 0}
                        onClick={() => onPlay?.({roll: true})}>
                    {rolled ? `Relancer (${state.rollsLeft})` : "Lancer les dés"}
                </button>
                {onPlay && (
                    <p className="morpion-hint">
                        {!rolled ? "Lance les dés pour commencer ton tour."
                            : state.rollsLeft > 0 ? "Clique sur les dés à garder, relance, ou choisis une case de ta colonne."
                                : "Plus de lancer : choisis une case de ta colonne."}
                    </p>
                )}
            </div>
            {sheet}
        </div>
    );
}

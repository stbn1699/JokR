import {FaTrophy} from "react-icons/fa";
import type {RoomResult} from "../../Services/multi.service.ts";
import type {PokerTableState} from "../../../backend/src/utils/pokerTable.ts";
import Avatar from "../Avatar/Avatar.tsx";
import {GameBoard} from "./GameBoard.tsx";

/**
 * Fin de partie, pour ceux qui étaient dans le salon :
 * - 3 joueurs ou plus : un podium (2e, 1er, 3e ; ex æquo à la même marche), les suivants dessous
 * - 1 contre 1 : le nom du vainqueur (ou « Match nul »)
 * Avec le plateau final quand le jeu en a un. « Retour au salon » ferme l'écran ; si le chef relance une partie
 * avant, l'écran se ferme tout seul (la page affiche le nouveau plateau, voir RoomPage).
 */

type ResultsProps = { result: RoomResult; you: string | null; onBack: () => void };

const placeLabel = (rank: number) => rank === 1 ? "1er" : `${rank}e`;
// points des jeux à score (Yams), buts au foot
const amount = (points: number, wins: boolean, chips: string | null, goals = false) => chips ? `${points > 0 ? "+" : ""}${points.toLocaleString("fr-FR")} ${chips}` : wins ? `${points} victoire${points > 1 ? "s" : ""}` : goals ? `${points} but${points > 1 ? "s" : ""}` : `${points} pts`;

export default function Results({result, you, onBack}: ResultsProps) {
    const {players} = result;
    const allFirst = players.every(p => p.rank === 1);
    const winners = players.filter(p => p.rank === 1);
    // match en plusieurs victoires : on compte les parties gagnées, pas des points
    const wins = result.series?.unit === "wins";
    // poker : gagné ou perdu, en crédits ou en jetons
    const chips = result.game === "poker" ? (result.state as PokerTableState).real ? "crédits" : "jetons" : null;
    // mise en crédits : ce que chacun a gagné ou perdu
    const money = (p: RoomResult["players"][number]) => p.credits === null ? null
        : <b className={`multi-results-credits ${p.credits > 0 ? "plus" : p.credits < 0 ? "minus" : ""}`}>{p.credits > 0 ? "+" : ""}{p.credits.toLocaleString("fr-FR")} crédits</b>;
    const forfeit = result.forfeit && <p className="multi-results-points">{result.forfeit} a quitté la partie</p>;
    const iWon = winners.some(p => p.id === you) && !allFirst;

    const seated = [...players].sort((a, b) => a.seat - b.seat);
    // partie arrêtée par un départ : pas de plateau final
    const board = !result.forfeit && <div className={`multi-results-board game-${result.game}`}><GameBoard game={result.game} state={result.state} small marks={seated.map(p => p.marks)} discs={seated.map(p => p.discs)}
                                                                                      players={seated.map(p => p.name)}/></div>;

    if (players.length <= 2) {
        const winner = winners[0];
        return (
            <section className="multi-results duel" aria-live="polite">
                {allFirst || !winner ? <><h2>Match nul</h2>{result.bet !== null && <p className="multi-results-points">Chacun reprend sa mise</p>}</> : (
                    <>
                        <FaTrophy className="multi-results-trophy" aria-hidden/>
                        <Avatar seed={winner.avatar} fallback={winner.name} size={5}/>
                        <h2>{iWon ? "Tu as gagné !" : `${winner.name} a gagné !`}</h2>
                        {winner.points !== null && (
                            <p className="multi-results-points">
                                {players.map(p => `${p.name} : ${amount(p.points ?? 0, wins, chips, result.game === "foot")}`).join(" · ")}
                            </p>
                        )}
                        {forfeit}
                        {result.bet !== null && <p className="multi-results-points">{players.map(p => <span key={p.id}>{p.name} {money(p)}</span>)}</p>}
                    </>
                )}
                {board}
                <button type="button" className="multi-btn primary big" onClick={onBack}>Retour au salon</button>
            </section>
        );
    }

    // marches du podium : 2e à gauche, 1er au milieu, 3e à droite (une marche vide si personne à ce rang)
    const step = (rank: number) => players.filter(p => p.rank === rank);
    const podium = [2, 1, 3].map(rank => ({rank, players: step(rank)}));
    const others = players.filter(p => p.rank > 3);

    return (
        <section className="multi-results" aria-live="polite">
            <h2>{iWon ? "Tu as gagné !" : allFirst ? "Égalité parfaite" : `${winners.map(w => w.name).join(" et ")} ${winners.length > 1 ? "gagnent" : "gagne"} !`}</h2>
            {forfeit}
            <div className="multi-podium">
                {podium.map(({rank, players: onStep}) => (
                    <div key={rank} className={`multi-podium-step rank-${rank}`}>
                        <div className="multi-podium-players">
                            {onStep.map(p => (
                                <span key={p.id} className={p.id === you ? "me" : ""}>
                                    <Avatar seed={p.avatar} fallback={p.name} size={rank === 1 ? 3.6 : 2.8}/>
                                    <span>{p.name}</span>
                                    {p.points !== null && <small>{amount(p.points, wins, chips)}</small>}
                                    {money(p)}
                                </span>
                            ))}
                        </div>
                        <div className="multi-podium-block">{placeLabel(rank)}</div>
                    </div>
                ))}
            </div>
            {others.length > 0 && (
                <ol className="multi-results-others">
                    {others.map(p => <li key={p.id} className={p.id === you ? "me" : ""}>{placeLabel(p.rank)} · {p.name}{p.points !== null && ` · ${amount(p.points, wins, chips)}`} {money(p)}</li>)}
                </ol>
            )}
            {board}
            <button type="button" className="multi-btn primary big" onClick={onBack}>Retour au salon</button>
        </section>
    );
}

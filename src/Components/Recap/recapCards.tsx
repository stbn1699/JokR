import type {ReactNode} from "react";
import type {Recap} from "../../../backend/src/utils/recap.ts";
import {RECAP_DATA_START, RECAP_YEAR} from "../../../backend/src/utils/recap.ts";
import {gameAt, shareTime} from "../../Services/share.ts";
import Avatar from "../Avatar/Avatar.tsx";
import {casinoAt, dayMonth, fr, jokerStats, oneIn, plural, recapCalendar, thinkingTime} from "./recapText.ts";
import {jokerImage, JOKERS} from "./recapJokers.ts";

/*
 * Contenu des cartes du récap, dans l'ordre du paquet. Une carte sans rien à raconter n'est pas dans le paquet (le
 * serveur renvoie null). Une idée par carte : un gros chiffre et une phrase.
 */

type Suit = "♠" | "♥" | "♦" | "♣";
export type RecapCard = { id: string; kind: "back" | "plain" | "joker"; suit?: Suit; content: ReactNode };

// Au-delà, « une sur 500 » n'aide plus à voir sa part : les points de la carte non plus
const MAX_DOTS = 40;

export function recapCards(recap: Recap, name: string, avatar: string | null): RecapCard[] {
    const {grids, days, daily, chance, quizz, duel, everyone} = recap;
    const cards: RecapCard[] = [{
        id: "cover", kind: "back", content: (
            <>
                <h2>{name}, voici ton année</h2>
                <div className="recap-big">{recap.year}</div>
                <p>{recap.joined > RECAP_DATA_START ? `Tu as rejoint JokR le ${dayMonth(recap.joined)}.`
                    : `JokR garde tes parties depuis le ${dayMonth(RECAP_DATA_START)}.`} Prends une carte.</p>
            </>
        ),
    }];
    const add = (id: string, suit: Suit, content: ReactNode) => cards.push({id, kind: "plain", suit, content});

    if (grids.count > 0) {
        add("grids", "♠", (
            <>
                <h2>Tu as réussi</h2>
                <div className="recap-big">{fr(grids.count)}</div>
                <p>{plural(grids.count, "grille")}, en {thinkingTime(grids.durationMs)} de réflexion</p>
            </>
        ));
        const top = grids.games[0]!.count;
        add("games", "♠", (
            <>
                <h2>{grids.count < 20 ? "Tes premiers jeux" : "Tes jeux de l'année"}</h2>
                <ol className="recap-games">
                    {grids.games.map(g => (
                        <li key={g.code}>
                            <img src={`/gameIcons/${g.code}.svg`} alt="" draggable={false}/>
                            <span>{g.name}<i style={{width: `${g.count / top * 100}%`}}/></span>
                            <b>{fr(g.count)}</b>
                        </li>
                    ))}
                </ol>
            </>
        ));
    }

    if (days) {
        const months = recapCalendar(recap);
        const outage = months.some(m => m.days.some(d => d.state === "outage"));
        add("days", "♥", (
            <>
                <h2>{days.played.length} jours de jeu{days.streak.length > 1 && <>, dont <em>{days.streak.length} d'affilée</em></>}</h2>
                <div className="recap-months" aria-hidden>
                    {months.map(m => (
                        <div key={m.name}>
                            {m.name}
                            <div className="recap-month">
                                {Array.from({length: m.blanks}, (_, i) => <i key={i} className="blank"/>)}
                                {m.days.map(d => <i key={d.date} className={d.state}/>)}
                            </div>
                        </div>
                    ))}
                </div>
                <p>
                    {days.hour !== null && `Ton heure préférée : ${days.hour} h. `}
                    {outage && "Les jours rayés, c'est JokR qui était en panne, pas toi."}
                </p>
            </>
        ));
    }

    if (daily) {
        const {best} = daily;
        const beaten = best ? best.total - best.rank : 0;
        add("daily", "♠", (
            <>
                <h2>Tes défis du jour</h2>
                <dl className="recap-trio">
                    <div><dd>{fr(daily.done)}</dd><dt>{plural(daily.done, "réussi")}</dt></div>
                    {daily.podiums > 0 && <div><dd>{fr(daily.podiums)}</dd><dt>{plural(daily.podiums, "podium")}</dt></div>}
                    {daily.wins > 0 && <div><dd>{fr(daily.wins)}</dd><dt>{plural(daily.wins, "victoire")}</dt></div>}
                </dl>
                {best && (
                    <p>Ton plus beau coup : {shareTime(best.durationMs)} {gameAt(best.code, best.name)} le {dayMonth(best.date)},
                        devant {beaten} {plural(beaten, "autre")}.</p>
                )}
            </>
        ));
    }

    if (chance) {
        add("chance", "♦", (
            <>
                <h2>Ton plus gros coup de chance</h2>
                <div className="recap-big long">+{fr(chance.gain)}</div>
                <p>{plural(chance.gain, "crédit")} d'un coup {casinoAt(chance.game)}, le {dayMonth(chance.date)}</p>
            </>
        ));
    }

    if (quizz) {
        add("quizz", "♣", (
            <>
                <h2>Au Quizz, tu as eu bon à</h2>
                <div className="recap-big">{quizz.percent} %</div>
                <p>sur {fr(quizz.answers)} réponses.{quizz.topic && ` Ton thème fort : ${quizz.topic}.`}</p>
            </>
        ));
    }

    if (duel) {
        const total = duel.wins + duel.losses + duel.draws;
        add("duel", "♥", (
            <>
                <h2>Ton duel de l'année</h2>
                <div className="recap-duel">
                    <Avatar seed={avatar} fallback={name} size={3.6} title={name}/>
                    <span className="recap-score">{duel.wins} – {duel.losses}</span>
                    <Avatar seed={duel.avatar} fallback={duel.username} size={3.6} title={duel.username}/>
                </div>
                <p>{total} défis contre {duel.username}{duel.draws > 0 && `, dont ${duel.draws} à égalité`}. {duel.wins === duel.losses
                    ? "La belle se joue en" : duel.wins > duel.losses ? "Prépare-toi à défendre ton titre en" : "La revanche se joue en"} {RECAP_YEAR + 1}.</p>
            </>
        ));
    }

    if (everyone.grids > 0) {
        const share = oneIn(grids.count, everyone.grids);
        const dots = share !== null && share > 1 && share <= MAX_DOTS;
        add("everyone", "♣", (
            <>
                <h2>Et tous ensemble ?</h2>
                {dots ? <div className="recap-dots" aria-hidden>{Array.from({length: share}, (_, i) => <i key={i} className={i === Math.floor(share / 3) ? "mine" : ""}/>)}</div>
                    : <div className="recap-big long">{fr(everyone.grids)}</div>}
                <p>
                    {dots ? `Les joueurs de JokR ont réussi ${fr(everyone.grids)} grilles en ${recap.year}. ` : `${plural(everyone.grids, "grille réussie", "grilles réussies")} sur JokR en ${recap.year}`}
                    {dots ? `Une sur ${share} était à toi.` : share === 1 ? ", et la plupart étaient à toi." : grids.count > 0 ? ", et tu y es pour quelque chose." : "."}
                </p>
            </>
        ));
    }

    if (recap.played) {
        const joker = JOKERS[recap.joker];
        cards.push({
            id: "joker", kind: "joker", content: (
                <>
                    <img className="recap-joker-art" src={jokerImage(recap.joker)} alt="" draggable={false}/>
                    <h2>{joker.name}</h2>
                    <p>{joker.text}</p>
                    <dl className="recap-stats">
                        {jokerStats(recap).map(s => <div key={s.label}><dd>{s.value}</dd><dt>{s.label}</dt></div>)}
                    </dl>
                </>
            ),
        });
    }
    return cards;
}

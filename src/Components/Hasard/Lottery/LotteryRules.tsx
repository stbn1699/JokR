import {LOTTERY_BASE_PRIZE, LOTTERY_PERCENT, LOTTERY_TICKET_CREDITS} from "../../../../backend/src/utils/lottery.ts";
import {fmt} from "./lotteryFormat.ts";

export default function LotteryRules() {
    return (
        <>
            <h3>Le principe</h3>
            <p>
                Trois loteries tournent en même temps : une du jour, une de la semaine et une du mois. Tu n'as rien à
                acheter : tes mises au Plinko, à la roulette, aux machines à sous, au blackjack, au Keno et au poker te donnent des tickets.
            </p>
            <ul>
                <li>Chaque tranche de {LOTTERY_TICKET_CREDITS} crédits misés sur la période te donne un ticket, dans les trois loteries à la fois
                    (moins de crédits par ticket avec l'amélioration « Prix du ticket » de la boutique).</li>
                <li>
                    La roue du jour peut aussi t'offrir des tickets : 1 000 pour la loterie du jour, 7 000 pour celle de
                    la semaine, ou 1 000 par jour du mois pour celle du mois. Ils comptent comme les autres pour le tirage,
                    mais n'augmentent pas la cagnotte (seules les mises la font grossir).
                </li>
                <li>Au tirage, un ticket gagnant est tiré au sort parmi tous ceux de la période : plus tu as de tickets, plus tu as de chances.</li>
                <li>
                    Le gagnant remporte la cagnotte. Elle démarre à {fmt(LOTTERY_BASE_PRIZE.day)} crédits pour la loterie
                    du jour, {fmt(LOTTERY_BASE_PRIZE.week)} pour celle de la semaine et {fmt(LOTTERY_BASE_PRIZE.month)} pour
                    celle du mois, puis grossit de {LOTTERY_PERCENT.day} % de tous les crédits misés par tout le monde
                    sur la période. Il est prévenu par une notification.
                </li>
            </ul>

            <h3>Les tirages</h3>
            <ul>
                <li><strong>Jour</strong> : chaque soir à 23 h 59.</li>
                <li><strong>Semaine</strong> : le dimanche à 23 h 59.</li>
                <li><strong>Mois</strong> : le dernier jour du mois à 23 h 59.</li>
            </ul>
            <p>Après un tirage, la cagnotte repart de son montant de départ : les mises suivantes comptent pour la période d'après.</p>
        </>
    );
}

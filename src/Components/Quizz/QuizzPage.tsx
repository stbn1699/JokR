import "./QuizzHub.scss";
import {useEffect, useState} from "react";
import RecapEntry from "../Recap/RecapEntry.tsx";
import {Link} from "react-router-dom";
import {FaBolt, FaUsers} from "react-icons/fa";
import {quizzService} from "../../Services/quizz.service.ts";
import {useAuth} from "../../Context/authContext.ts";
import {useQuestionCounts, useQuizzTopics} from "./useQuizzTopics.ts";
import {ATTACK_MS} from "../../../backend/src/utils/quizzAttack.ts";

/**
 * Onglet « Quizz » (/quizz) : deux entrées.
 * - Solo (/quizz/solo) : choix des thèmes puis time attack ;
 * - Multi (/quizz/multi) : salons entre amis, sans limite de joueurs.
 * En dessous, discrets : créer un thème (liste de mes thèmes si j'en ai déjà, sinon l'éditeur).
 */
export default function QuizzPage() {
    const {isLoggedIn} = useAuth();
    const topics = useQuizzTopics();
    const counts = useQuestionCounts();
    const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : null;
    const [hasThemes, setHasThemes] = useState(false);
    const [multi, setMulti] = useState<{ rooms: number; invites: number } | null>(null);

    useEffect(() => {
        if (!isLoggedIn) return;
        const controller = new AbortController();
        quizzService.myThemes(controller.signal).then(list => setHasThemes(list.length > 0)).catch(() => undefined);
        quizzService.myRooms(controller.signal).then(r => setMulti({rooms: r.rooms.length, invites: r.invites.length})).catch(() => undefined);
        return () => controller.abort();
    }, [isLoggedIn]);

    const multiMeta = !isLoggedIn ? "Connecte-toi pour jouer avec tes ami·e·s"
        : multi?.invites ? `${multi.invites} invitation${multi.invites > 1 ? "s" : ""} en attente`
            : multi?.rooms ? "Tu es dans un salon : reprends ta place" : "Crée un salon et invite tes ami·e·s";

    return (
        <main className="qz-page qz-home">
            <header className="qz-home-head">
                <h1>Quizz</h1>
                <p className="qz-sub">{topics.length} thèmes{total ? ` · ${total.toLocaleString("fr-FR")} questions` : ""}</p>
            </header>
            <RecapEntry/>
            <div className="qz-modes">
                <Link to="/quizz/solo" className="qz-mode solo">
                    <span className="qz-mode-icon"><FaBolt aria-hidden/></span>
                    <strong>Solo</strong>
                    <span>Time attack : {ATTACK_MS / 1000} secondes pour un maximum de bonnes réponses, sur les thèmes de ton choix.</span>
                    <small>Un thème, plusieurs, ou tous</small>
                </Link>
                <Link to="/quizz/multi" className="qz-mode multi">
                    <span className="qz-mode-icon"><FaUsers aria-hidden/></span>
                    <strong>Multi</strong>
                    <span>Un salon avec tes ami·e·s, autant de joueurs que vous voulez : les mêmes questions, en même temps.</span>
                    <small className={multi?.invites ? "hot" : ""}>{multiMeta}</small>
                </Link>
            </div>
            <nav className="qz-home-links">
                <Link to={isLoggedIn && hasThemes ? "/quizz/creer" : "/quizz/creer/nouveau"}>Créer un thème</Link>
            </nav>
        </main>
    );
}

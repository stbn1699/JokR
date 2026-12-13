import "./QuizzHub.scss";
import {useState} from "react";
import {Link, useNavigate} from "react-router-dom";
import {FaArrowLeft, FaBolt} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import type {TopicChoice} from "../../Services/quizz.service.ts";
import {ATTACK_MS, ATTACK_PENALTY_MS} from "../../../backend/src/utils/quizzAttack.ts";
import QuizzTopicPicker from "./QuizzTopicPicker.tsx";
import {useQuestionCounts, useQuizzTopics} from "./useQuizzTopics.ts";
import {attackPath, useAttackBest} from "./quizzRecords.ts";

/**
 * Solo du Quizz (/quizz/solo) : choix des thèmes (un, plusieurs ou tous), puis partie en time attack
 * (/quizz/solo/jouer?themes=a,b ou ?themes=all, voir QuizzAttack). La sélection est retenue dans ce navigateur.
 */

const STORAGE = "quizz-solo-themes";

function readSelection(): string[] {
    try {
        const list = JSON.parse(localStorage.getItem(STORAGE) ?? "[]") as unknown;
        return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
    } catch {
        return [];
    }
}

export default function QuizzSolo() {
    const navigate = useNavigate();
    const {isLoggedIn} = useAuth();
    const topics = useQuizzTopics();
    const counts = useQuestionCounts();
    const [chosen, setChosen] = useState<string[]>(readSelection);
    const selected = chosen.filter(id => topics.some(t => t.id === id));
    const all = selected.length === topics.length;
    const choice: TopicChoice | null = selected.length === 0 ? null : all ? "all" : selected;
    const best = useAttackBest(choice, isLoggedIn);
    const questions = selected.reduce((n, id) => n + (counts?.[id] ?? 0), 0);

    const update = (list: string[]) => {
        setChosen(list);
        try {
            localStorage.setItem(STORAGE, JSON.stringify(list));
        } catch {
            // stockage indisponible : la sélection n'est pas retenue
        }
    };

    return (
        <main className="qz-page">
            <Link to="/quizz" className="qz-back"><FaArrowLeft aria-hidden/> Quizz</Link>
            <QuizzTopicPicker
                title="Solo"
                intro={<>Time attack : {ATTACK_MS / 1000} secondes pour un maximum de bonnes réponses. Une erreur coûte {ATTACK_PENALTY_MS / 1000} secondes.</>}
                selected={selected}
                onToggle={t => update(selected.includes(t.id) ? selected.filter(id => id !== t.id) : [...selected, t.id])}>
                <div className="qz-bar" role="region" aria-label="Sélection">
                    <span className="qz-bar-text">
                        <strong>{selected.length === 0 ? "Aucun thème" : all ? "Tous les thèmes" : `${selected.length} thème${selected.length > 1 ? "s" : ""}`}</strong>
                        <small>{selected.length === 0 ? "Choisis un ou plusieurs thèmes"
                            : `${counts ? `${questions.toLocaleString("fr-FR")} questions · ` : ""}record ${best}`}</small>
                    </span>
                    <button type="button" className="qz-btn ghost" onClick={() => update(all ? [] : topics.map(t => t.id))}>
                        {all ? "Aucun" : "Tout"}
                    </button>
                    <button type="button" className="qz-btn primary" disabled={!choice} onClick={() => choice && navigate(attackPath(choice))}>
                        <FaBolt aria-hidden/> Jouer
                    </button>
                </div>
            </QuizzTopicPicker>
        </main>
    );
}

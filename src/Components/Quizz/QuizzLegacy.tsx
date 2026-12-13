import {Navigate, useParams, useSearchParams} from "react-router-dom";
import {ALL_TOPICS_ID, CATEGORY_MIX_PREFIX} from "../../../backend/src/utils/quizzMixes.ts";

/**
 * Anciennes adresses d'une partie (/quizz/<thème>/solo et /quizz/<thème>/duel, liens partagés ou gardés en
 * favori) : le solo mène au time attack sur le même thème (ou le même mélange), le duel au Multi, avec ce thème
 * pour le salon à créer. Une catégorie entière ramène au choix des thèmes.
 */
export default function QuizzLegacy() {
    const {topicId = "", mode} = useParams();
    const themes = useSearchParams()[0].get("themes");
    const list = topicId === ALL_TOPICS_ID ? "all" : topicId.startsWith(CATEGORY_MIX_PREFIX) ? null
        : topicId.startsWith("mix-") ? themes : topicId;
    if (!list) return <Navigate to="/quizz/solo" replace/>;
    if (mode === "duel") return <Navigate to={list === "all" ? "/quizz/multi" : `/quizz/multi?themes=${list}`} replace/>;
    return <Navigate to={`/quizz/solo/jouer?themes=${list}`} replace/>;
}

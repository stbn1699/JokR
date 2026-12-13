import "./QuizzHub.scss";
import {type CSSProperties, type ReactNode, useState} from "react";
import {Link} from "react-router-dom";
import {FaCheck, FaInfo, FaSearch} from "react-icons/fa";
import {QUIZZ_CATEGORIES, type QuizzTopic} from "./topics/index.ts";
import {normalize, useQuizzTopics} from "./useQuizzTopics.ts";
import QuizzIcon from "./QuizzIcon.tsx";

/**
 * Choix des thèmes du Quizz : recherche, filtre par catégorie (une ligne qui défile), tuiles compactes (icône et
 * nom) à cocher. Sert au solo (/quizz/solo) et aux salons multi (ajout de thèmes, propositions).
 * Le ⓘ d'une tuile ouvre la fiche du thème (présentation, proposer des questions).
 * `single` : un seul thème à la fois (proposition d'un membre de salon). `children` : la barre d'action, qui
 * flotte en bas de l'écran (au-dessus de la barre de navigation du téléphone).
 */

type Props = {
    selected: string[];
    onToggle: (topic: QuizzTopic) => void;
    // thèmes cachés (déjà dans le salon, pour une proposition d'ajout)
    hidden?: string[];
    title: ReactNode;
    intro?: ReactNode;
    children?: ReactNode;
};

export default function QuizzTopicPicker({selected, onToggle, hidden = [], title, intro, children}: Props) {
    const topics = useQuizzTopics();
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState<string | null>(null);
    const query = normalize(search.trim());
    const categories = QUIZZ_CATEGORIES.filter(c => topics.some(t => t.category === c.id));
    const shown = topics.filter(t => !hidden.includes(t.id)
        && (!category || t.category === category)
        && (!query || normalize(`${t.name} ${t.description}`).includes(query)));

    return (
        <div className="qz-picker">
            <div className="qz-picker-head">
                <h1>{title}</h1>
                {intro && <p className="qz-sub">{intro}</p>}
                <label className="qz-search">
                    <FaSearch aria-hidden/>
                    <input type="search" value={search} onChange={e => setSearch(e.target.value)}
                           placeholder="Chercher un thème" aria-label="Chercher un thème"/>
                </label>
                <div className="qz-filters" role="group" aria-label="Catégories">
                    <button type="button" className={`qz-filter ${category === null ? "on" : ""}`} onClick={() => setCategory(null)}>Tous</button>
                    {categories.map(c => (
                        <button key={c.id} type="button" className={`qz-filter ${category === c.id ? "on" : ""}`}
                                onClick={() => setCategory(category === c.id ? null : c.id)}>{c.label}</button>
                    ))}
                </div>
            </div>

            <div className="qz-tiles">
                {shown.map(t => {
                    const on = selected.includes(t.id);
                    return (
                        <div key={t.id} className={`qz-tile ${on ? "on" : ""}`} style={{"--c": t.color} as CSSProperties}>
                            <button type="button" className="qz-tile-main" aria-pressed={on} onClick={() => onToggle(t)}>
                                <span className="qz-tile-icon"><QuizzIcon icon={t.icon}/></span>
                                <span className="qz-tile-name">{t.name}</span>
                                {on && <FaCheck className="qz-tile-check" aria-hidden/>}
                            </button>
                            <Link to={`/quizz/${t.id}`} className="qz-tile-info" title={`Fiche du thème ${t.name}`}
                                  aria-label={`Fiche du thème ${t.name}`}><FaInfo aria-hidden/></Link>
                        </div>
                    );
                })}
            </div>
            {shown.length === 0 && <p className="qz-empty">Aucun thème ne correspond{search.trim() ? ` à « ${search.trim()} »` : ""}.</p>}
            {children}
        </div>
    );
}

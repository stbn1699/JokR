import type {QuizzThemesRepository} from "../repository/QuizzThemes.repository.js";
import {QUIZZ_TOPIC_CATEGORIES} from "../utils/quizz.js";
import {parseAttackTopics} from "../utils/quizzAttack.js";

/*
 * Thèmes choisis pour une partie (time attack, salon multi) : une liste d'identifiants ou "all".
 * Seuls les thèmes du site et ceux des joueurs validés sont jouables ; chacun avec sa catégorie (statistiques).
 */

export type TopicSelection = { ids: string[]; selection: string[] | "all"; categories: Record<string, string> };

export async function playableCategories(themes: QuizzThemesRepository): Promise<Record<string, string>> {
    const out: Record<string, string> = {...QUIZZ_TOPIC_CATEGORIES};
    for (const t of await themes.approved()) out[t.id] = t.category;
    return out;
}

// Thèmes choisis → identifiants vérifiés, ou un message d'erreur
export async function resolveTopics(themes: QuizzThemesRepository, value: unknown): Promise<TopicSelection | string> {
    const selection = parseAttackTopics(value);
    if (!selection) return "Choisis au moins un thème";
    const categories = await playableCategories(themes);
    if (selection === "all") return {ids: Object.keys(categories), selection, categories};
    if (selection.some(id => !categories[id])) return "Thème introuvable";
    return {ids: selection, selection, categories};
}

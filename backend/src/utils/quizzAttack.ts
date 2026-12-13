import {type DuelQuestion} from "./quizzDuel.js";
import {ALL_TOPICS_ID, customMixId} from "./quizzMixes.js";

/*
 * Solo du Quizz en time attack. Partagé avec le site (src/Components/Quizz/QuizzAttack.tsx).
 * - ATTACK_MS en tout ; les questions s'enchaînent sans temps de lecture, tirées au hasard dans les thèmes choisis
 *   (ATTACK_POOL au plus, sans répétition dans la partie) ;
 * - bonne réponse : +1 point ; mauvaise : ATTACK_PENALTY_MS de moins au chrono ;
 * - record par sélection de thèmes (attackKey : un thème, tous les thèmes, ou l'empreinte d'une liste).
 * Le serveur tire les questions et enregistre la partie (joueur connecté) ; il recompte les points et vérifie
 * la durée à la fin (attackValid) avant de compter le record et de verser la récompense.
 */

export const ATTACK_MS = 60_000;
export const ATTACK_PENALTY_MS = 3_000;
export const ATTACK_POOL = 150;
// marge de réseau sur la durée d'une partie (début et fin)
export const ATTACK_SLACK_MS = 5_000;
// thèmes choisis au plus (au-delà : « tous les thèmes »)
export const ATTACK_TOPICS_MAX = 300;

export type AttackQuestion = DuelQuestion & { key: string; topic: string };

const TOPIC_ID = /^[a-z0-9-]{1,60}$/;

// Thèmes choisis : une liste d'identifiants, ou "all" (tous les thèmes) ; null si ce n'est pas valable
export function parseAttackTopics(value: unknown): string[] | "all" | null {
    if (value === "all") return "all";
    if (!Array.isArray(value) || value.length === 0) return null;
    const ids = [...new Set(value)];
    if (ids.length > ATTACK_TOPICS_MAX || ids.some(id => typeof id !== "string" || !TOPIC_ID.test(id))) return null;
    return ids as string[];
}

// Clé du record d'une sélection : le thème seul, « tout », ou l'empreinte de la liste (même liste, même clé)
export function attackKey(topics: string[] | "all"): string {
    if (topics === "all") return ALL_TOPICS_ID;
    if (topics.length === 1) return topics[0]!;
    return customMixId(topics);
}

// Temps restant après `elapsedMs` de partie et `wrong` erreurs
export const attackTimeLeft = (elapsedMs: number, wrong: number): number =>
    Math.max(0, ATTACK_MS - elapsedMs - wrong * ATTACK_PENALTY_MS);

/*
 * Partie finie dans les règles : sa durée réelle plus les pénalités fait bien ATTACK_MS (à la marge près).
 * Une partie envoyée d'un coup par un script, ou abandonnée, ne compte pas.
 */
export function attackValid(lastedMs: number, wrong: number): boolean {
    const total = lastedMs + wrong * ATTACK_PENALTY_MS;
    return total >= ATTACK_MS - ATTACK_SLACK_MS && lastedMs <= ATTACK_MS + ATTACK_SLACK_MS * 2;
}

// Récompense d'une partie valide : 1 XP par bonne réponse, 1 crédit toutes les 12
export const ATTACK_POINTS_PER_CREDIT = 12;
export const attackReward = (score: number) => ({xp: Math.max(0, score), credits: Math.floor(Math.max(0, score) / ATTACK_POINTS_PER_CREDIT)});

export type Rng = () => number;

export function shuffled<T>(items: readonly T[], rng: Rng = Math.random): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
}

// Question en base (la bonne réponse en premier) → question jouée, réponses mélangées
export function dealQuestion(q: { id: string; topic: string; question: string; answers: string[] }, rng: Rng = Math.random): AttackQuestion {
    const order = shuffled([0, 1, 2, 3], rng);
    return {question: q.question, answers: order.map(i => q.answers[i]!), correct: order.indexOf(0), topic: q.topic, key: `q:${q.id}`};
}

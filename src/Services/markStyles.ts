/*
 * Signes du morpion (multijoueur) : au crayon (offerts), ou achetés dans la boutique (mêmes identifiants que
 * backend/src/utils/gameStyles.ts). Chacun joue avec les siens, croix ou ronds selon sa place, et tout le salon les voit.
 * La matière décide du dessin (Components/Multi/Mark.tsx) et des sons (markSounds.ts, soundKits.ts).
 */

export type MarkMaterial = "pencil" | "ice" | "fire";

export type MarkStyle = { id: string; slug: string; name: string; description: string; free: boolean; season?: boolean; material: MarkMaterial };

const STYLES: Omit<MarkStyle, "id">[] = [
    {slug: "classique", name: "Au crayon", description: "La croix et le rond tracés à la mine, comme sur une feuille.", free: true, material: "pencil"},
    {slug: "glace", name: "Glace", description: "Tes croix et tes ronds taillés dans la glace : elle crisse, puis craque. Ton adversaire les voit et les entend aussi.",
        free: false, material: "ice"},
    {slug: "feu", name: "Feu", description: "Tes croix et tes ronds s'enflamment comme une allumette, puis crépitent. Ton adversaire les voit et les entend aussi.",
        free: false, material: "fire"},
];

export const MARK_STYLES: MarkStyle[] = STYLES.map(s => ({...s, id: `signes-${s.slug}`}));

export const findMarkStyle = (id: string | null | undefined) => MARK_STYLES.find(s => s.id === id);

// Matière d'un identifiant (inconnu ou null : le crayon)
export const markMaterial = (id: string | null | undefined): MarkMaterial => findMarkStyle(id)?.material ?? "pencil";

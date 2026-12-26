/*
 * Jetons du quatre en ligne (multijoueur) : en plastique (offerts), ou achetés dans la boutique (mêmes identifiants que
 * backend/src/utils/gameStyles.ts). Chacun joue avec les siens et tout le salon les voit. Dans toutes les matières, la
 * place 0 reste jaune à étoile et la place 1 rouge à anneau.
 * La matière décide du dessin (Components/Multi/Disc.tsx) et des sons (discSounds.ts, soundKits.ts).
 */

export type DiscMaterial = "classic" | "ice" | "fire" | "metal" | "biscuit" | "gem";

export type DiscStyle = { id: string; slug: string; name: string; description: string; free: boolean; season?: boolean; material: DiscMaterial };

const STYLES: Omit<DiscStyle, "id">[] = [
    {slug: "classique", name: "Classiques", description: "Les jetons en plastique, qui claquent au fond de la grille.", free: true, material: "classic"},
    {slug: "glace", name: "Glace", description: "Des palets taillés dans la glace, qui scintillent et tintent en arrivant.", free: false, material: "ice"},
    {slug: "feu", name: "Feu", description: "Des braises qui soufflent en tombant, puis vacillent dans la grille.", free: false, material: "fire"},
    {slug: "metal", name: "Pièces", description: "Une pièce d'or et une pièce de cuivre, avec leur tintement et un reflet qui passe.", free: false, material: "metal"},
    {slug: "biscuit", name: "Biscuits", description: "Un sablé doré et un biscuit à la confiture rouge, qui croquent et font des miettes.", free: false, material: "biscuit"},
    {slug: "gemme", name: "Pierres précieuses", description: "Une topaze et un rubis taillés, pleins d'éclats, au son de cristal.", free: false, material: "gem"},
];

export const DISC_STYLES: DiscStyle[] = STYLES.map(s => ({...s, id: `palets-${s.slug}`}));

export const findDiscStyle = (id: string | null | undefined) => DISC_STYLES.find(s => s.id === id);

// Matière d'un identifiant (inconnu ou null : le plastique)
export const discMaterial = (id: string | null | undefined): DiscMaterial => findDiscStyle(id)?.material ?? "classic";

export type DiscMaterials = [DiscMaterial, DiscMaterial];

// Matière des jetons de chaque place, d'après les styles des joueurs (`discs` du salon)
export const discMaterials = (discs?: (string | null)[]): DiscMaterials => [discMaterial(discs?.[0]), discMaterial(discs?.[1])];

// Les six couleurs du Mastermind, dans l'ordre des numéros envoyés au serveur (0 = blanc… 5 = violet)
export const MASTERMIND_COLORS = [
    {name: "Blanc", value: "#f8fafc"},
    {name: "Vert", value: "#22c55e"},
    {name: "Bleu", value: "#3b82f6"},
    {name: "Rouge", value: "#ef4444"},
    {name: "Orange", value: "#f97316"},
    {name: "Violet", value: "#a855f7"},
] as const;

// Ligne en cours : une couleur ou null par pion, et le pion choisi (celui que la prochaine couleur remplit)
export type DraftRow = { pegs: (number | null)[]; cursor: number };

export const emptyRow = (size: number): DraftRow => ({pegs: Array.from({length: size}, () => null), cursor: 0});

export const isComplete = (row: DraftRow): row is { pegs: number[]; cursor: number } => row.pegs.every(p => p !== null);

// Premier pion vide à partir de `from` (en revenant au début), ou `from` si la ligne est pleine
function nextEmpty(pegs: (number | null)[], from: number): number {
    for (let step = 0; step < pegs.length; step++) {
        const i = (from + step) % pegs.length;
        if (pegs[i] === null) return i;
    }
    return from;
}

// Pose une couleur sur le pion choisi, puis passe au pion vide suivant
export function placeColor(row: DraftRow, color: number): DraftRow {
    const pegs = row.pegs.map((p, i) => i === row.cursor ? color : p);
    const full = pegs.every(p => p !== null);
    return {pegs, cursor: full ? Math.min(row.cursor + 1, pegs.length - 1) : nextEmpty(pegs, row.cursor + 1)};
}

// Clic sur un pion : le choisir ; s'il était déjà choisi et coloré, le vider
export function pickPeg(row: DraftRow, index: number): DraftRow {
    if (index === row.cursor && row.pegs[index] !== null) {
        return {pegs: row.pegs.map((p, i) => i === index ? null : p), cursor: index};
    }
    return {...row, cursor: index};
}

// Retour arrière : vide le pion choisi s'il est coloré, sinon le dernier pion coloré avant lui
export function erase(row: DraftRow): DraftRow {
    let index = row.cursor;
    if (row.pegs[index] === null) {
        index = -1;
        for (let i = row.cursor - 1; i >= 0; i--) {
            if (row.pegs[i] !== null) {
                index = i;
                break;
            }
        }
        if (index < 0) return row;
    }
    return {pegs: row.pegs.map((p, i) => i === index ? null : p), cursor: index};
}

// Clavier : 1 à 6 (ou & é " ' ( - sans Maj sur un clavier AZERTY) pour les six couleurs
const AZERTY_DIGITS = ["&", "é", "\"", "'", "(", "-"];

export function colorForKey(key: string): number | null {
    if (/^[1-6]$/.test(key)) return Number(key) - 1;
    const index = AZERTY_DIGITS.indexOf(key);
    return index >= 0 ? index : null;
}

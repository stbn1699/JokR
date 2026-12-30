/**
 * Le crayon du morpion et du morpion ultime : les traits de chaque signe et leurs durées (ms), partagés par le dessin
 * (Morpion.tsx) et par les sons (soundKits.ts), pour que le grattement suive la mine.
 * Fichier sans import : soundKits.ts le lit, et pencil.ts dépend des sons.
 * Les signes de glace et de feu (boutique) suivent les mêmes durées, avec leur dessin (Mark.tsx) et leurs sons.
 */
export type Stroke = { d: string; at: number; ms: number };

// tracés à main levée, dans un carré de 100
export const STROKES: Record<0 | 1, Stroke[]> = {
    0: [
        {d: "M21 23 C37 38 61 63 79 78", at: 0, ms: 170},
        {d: "M78 21 C63 36 38 62 22 79", at: 270, ms: 170},
    ],
    1: [{d: "M57 21 C36 17 20 32 20 51 C20 70 35 81 51 80 C69 79 81 66 80 48 C79 31 66 20 47 22", at: 0, ms: 440}],
};
export const STRIKE_MS = 240;
export const RUB_MS = 420;

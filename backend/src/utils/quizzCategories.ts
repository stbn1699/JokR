// Catégories des thèmes du Quizz (src/Components/Quizz/topics/types.ts, même ordre) : un test du site vérifie la liste.
// Fichier sans import : quizzThemes.ts et quizzMixes.ts s'en servent tous les deux.
export const THEME_CATEGORIES = ["cinema", "series", "jeux-video", "livres", "anime", "musique", "sport", "internet", "culture"] as const;
export type ThemeCategory = typeof THEME_CATEGORIES[number];

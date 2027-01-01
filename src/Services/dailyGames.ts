// XP et crédits multipliés au défi du jour (même valeur que DAILY_REWARD_MULTIPLIER côté serveur)
export const DAILY_REWARD_MULTIPLIER = 2;

// « Retour aux défis » : l'accueil, avec le filtre « Défi du jour » choisi
export const DAILY_HOME = "/?filtre=defi";

// « Voir le classement » : le classement du défi du jour de ce jeu
export const dailyRankingPath = (code?: string) => `/classements?onglet=defi${code ? `&jeu=${code.toLowerCase()}` : ""}`;

// Noms des jeux du défi du jour et description de leur grille (taille, cases à remplir)
export const DAILY_GAME_NAMES: Record<string, string> = {SUDOKU: "Sudoku", BINERO: "Binero", RIKUDO: "Rikudo", TECTONIC: "Tectonic", GALAXIES: "Galaxies", SHIKAKU: "Shikaku", QUEENS: "Queens", TRACE: "Tracé", DEVIMOT: "Devimot", ECHELLE: "Échelle", MOTSMELES: "Mots mêlés", MOTSACASER: "Mots à caser", COLORIA: "Coloria", TUYAUX: "Tuyaux", LIENS: "Liens", BOUCHON: "Bouchon", PATURAGES: "Pâturages", BOUCLE: "Boucle", DEMINEUR: "Démineur", MASTERMIND: "Mastermind"};

export function dailyGridLabel(code: string, size: number, emptyCells: number): string {
    // Rikudo : size = nombre de cases du plateau ; Galaxies, Shikaku et Queens : emptyCells = aide donnée
    if (code === "RIKUDO") return `${size} cases · ${emptyCells} à remplir`;
    if (code === "GALAXIES") return `${size}×${size} · ${emptyCells === 0 ? "sans aide" : `${emptyCells} murs donnés`}`;
    if (code === "SHIKAKU") return `${size}×${size} · ${emptyCells === 0 ? "sans aide" : `${emptyCells} rectangles donnés`}`;
    if (code === "QUEENS") return `${size}×${size} · ${emptyCells === 0 ? "sans aide" : `${emptyCells} dames données`}`;
    if (code === "TRACE") return `${size}×${size} · ${emptyCells === 0 ? "sans aide" : `${emptyCells} numéro${emptyCells > 1 ? "s" : ""} en plus`}`;
    if (code === "COLORIA") return `${size} zones · ${emptyCells} couleurs`;
    if (code === "TUYAUX") return `${size}×${size} · ${emptyCells === 0 ? "sans aide" : `${emptyCells} cases données`}`;
    if (code === "LIENS") return `${size}×${size} · ${emptyCells} paires`;
    if (code === "BOUCHON") return `${size}×${size} · ${emptyCells} coups`;
    if (code === "PATURAGES") return `${size}×${size} · ${emptyCells === 0 ? "sans aide" : `${emptyCells} carrés donnés`}`;
    if (code === "BOUCLE") return `${size}×${size} · ${emptyCells} murs`;
    if (code === "DEMINEUR") return `${size}×${size} · ${emptyCells} mines`;
    if (code === "MASTERMIND") return `${size} pions · ${emptyCells} couleurs`;
    if (code === "DEVIMOT") return `${size} lettres · ${emptyCells} essais`;
    if (code === "ECHELLE") return `${size} lettres · ${emptyCells} étapes`;
    if (code === "MOTSMELES") return `${size}×${size} · ${emptyCells} mots`;
    if (code === "MOTSACASER") return `${size}×${size} · ${emptyCells === 0 ? "aucun mot placé" : `${emptyCells} mots placés`}`;
    return `${size}×${size} · ${emptyCells} cases`;
}

import type {RoomGameCode} from "../../Services/multi.service.ts";

/**
 * Jeux de l'onglet Multijoueur, dans l'ordre d'affichage (page des jeux et choix du chef dans le salon d'attente).
 * `code` null : jeu prévu, pas encore jouable (carte « bientôt »).
 */
export type MultiGame = { code: RoomGameCode | null; name: string; text: string; icon: string; players: string };

export const MULTI_GAMES: MultiGame[] = [
    {code: "morpion", name: "Morpion", text: "Aligne trois signes avant ton adversaire", icon: "/gameIcons/MORPION.svg", players: "2 joueurs"},
    {code: "ultime", name: "Morpion ultime", text: "9 morpions dans un morpion : chaque coup choisit la grille de l'adversaire",
        icon: "/gameIcons/MORPIONULTIME.svg", players: "2 joueurs"},
    {code: "quatre", name: "Quatre en ligne", text: "Lâche tes jetons et aligne-en quatre", icon: "/gameIcons/QUATREENLIGNE.svg", players: "2 joueurs"},
    {code: "yams", name: "Yams", text: "Cinq dés, trois lancers, une grille à remplir", icon: "/gameIcons/YAMS.svg", players: "2 à 6 joueurs"},
    {code: "chromo", name: "Chromo", text: "Suis la couleur ou le chiffre, et vide ta main le premier", icon: "/gameIcons/CHROMO.svg",
        players: "2 à 8 joueurs"},
    {code: "billard", name: "Billard", text: "Jeu de la 8 : rentre ton groupe, puis la noire", icon: "/gameIcons/BILLARD.svg", players: "2 joueurs"},
    {code: "foot", name: "Foot de palets", text: "Lance tes palets, fais des passes et marque avant l'autre", icon: "/gameIcons/FOOT.svg", players: "2 joueurs"},
    {code: "poker", name: "Poker", text: "À l'ancienne ou Texas Hold'em, pour des crédits ou pour le plaisir", icon: "/gameIcons/POKERTABLE.svg",
        players: "2 à 6 joueurs"},
];

export const multiGameName = (code: RoomGameCode) => MULTI_GAMES.find(g => g.code === code)?.name ?? code;

// Jeux qui affichent eux-mêmes les joueurs et le tour (la page du salon n'en remet pas)
export const OWN_HUD: RoomGameCode[] = ["billard", "chromo", "foot", "poker"];

// Jeux dont la page attend la fin de l'animation du dernier coup (onSettled) avant l'écran de résultat
export const WAITS_END: RoomGameCode[] = [...OWN_HUD, "quatre", "morpion", "ultime", "yams"];

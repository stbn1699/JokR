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
    {code: null, name: "Jeux de cartes", text: "Des parties de cartes entre ami·e·s", icon: "/gameIcons/CARTES.svg", players: "bientôt"},
];

export const multiGameName = (code: RoomGameCode) => MULTI_GAMES.find(g => g.code === code)?.name ?? code;

import {GiStoneTower} from "react-icons/gi";
import type {QuizzTopic} from "./types.ts";

export const chantsOfSennaar: QuizzTopic = {
    id: "chants-of-sennaar",
    name: "Chants of Sennaar",
    description: "Une tour, cinq peuples et des glyphes à déchiffrer",
    category: "jeux-video",
    icon: GiStoneTower,
    color: "#e0a458",
    wiki: {
        summary: [
            "Chants of Sennaar est un jeu d'aventure et de réflexion du studio toulousain Rundisc, fondé par Julien Moya et Thomas Panuel, édité par Focus Entertainment et sorti en septembre 2023.",
            "Inspiré du mythe de la tour de Babel, il fait gravir à un voyageur muet une tour où vivent cinq peuples qui ne se comprennent plus : Dévots, Guerriers, Bardes, Alchimistes et Anachorètes. Le joueur déchiffre leurs langues, glyphe après glyphe, à l'aide d'un carnet, puis les relie entre eux.",
            "Le jeu a remporté le Pégase du meilleur jeu de l'année 2023 et a été nommé aux Game Awards dans la catégorie Games for Impact.",
        ],
        facts: [
            ["Studio", "Rundisc (Toulouse)"],
            ["Éditeur", "Focus Entertainment"],
            ["Sortie", "5 septembre 2023"],
            ["Genre", "Aventure, réflexion"],
            ["Inspiration", "La tour de Babel"],
        ],
        url: "https://fr.wikipedia.org/wiki/Chants_of_Sennaar",
    },
};

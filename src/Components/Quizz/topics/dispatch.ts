import {GiWalkieTalkie} from "react-icons/gi";
import type {QuizzTopic} from "./types.ts";

export const dispatch: QuizzTopic = {
    id: "dispatch",
    name: "Dispatch",
    description: "Un héros sans armure et une équipe d'anciens méchants",
    category: "jeux-video",
    icon: GiWalkieTalkie,
    color: "#6366f1",
    wiki: {
        summary: [
            "Dispatch est un jeu d'aventure narratif en huit épisodes du studio américain AdHoc Studio, fondé par d'anciens de Telltale Games. Sorti chaque semaine entre octobre et novembre 2025, il s'est vendu à plus d'un million d'exemplaires en une dizaine de jours.",
            "Dans un Los Angeles où les super-pouvoirs sont courants, Robert Robertson, alias Mecha Man, perd l'usage de son armure et devient répartiteur au Superhero Dispatch Network. Il doit y diriger la Z-Team, une équipe d'anciens super-vilains en quête de rédemption.",
            "Le jeu mêle choix de dialogue, scènes animées comme une série et une gestion où l'on envoie les héros sur les urgences de la ville. Robert est doublé par Aaron Paul, aux côtés de Laura Bailey, Jeffrey Wright et Matthew Mercer.",
        ],
        facts: [
            ["Studio", "AdHoc Studio"],
            ["Sortie", "22 octobre 2025"],
            ["Épisodes", "8"],
            ["Genre", "Aventure narrative, gestion"],
            ["Héros", "Robert Robertson (Aaron Paul)"],
        ],
        url: "https://fr.wikipedia.org/wiki/Dispatch_(jeu_vid%C3%A9o)",
    },
};

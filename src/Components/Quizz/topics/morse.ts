import {MorseIcon} from "./icons.tsx";
import type {QuizzTopic} from "./types.ts";

export const morse: QuizzTopic = {
    id: "morse",
    name: "Code morse",
    description: "Points, traits : les 26 lettres et les 10 chiffres",
    category: "culture",
    icon: MorseIcon,
    color: "#0891b2",
    wiki: {
        summary: [
            "Le code morse transmet un texte à l'aide de deux signaux, un court (le point) et un long (le trait). Il a été mis au point à partir de 1838 par Samuel Morse et Alfred Vail pour le télégraphe électrique.",
            "Chaque lettre et chaque chiffre a son code : les lettres les plus fréquentes en anglais ont les codes les plus courts (E s'écrit • et T s'écrit −), et tous les chiffres comptent cinq signes. Le signal de détresse SOS s'écrit • • • − − − • • •.",
            "Ce thème couvre le morse international : retrouver la lettre ou le chiffre d'un code, et le code d'une lettre ou d'un chiffre.",
        ],
        facts: [
            ["Inventeurs", "Samuel Morse et Alfred Vail"],
            ["Création", "À partir de 1838"],
            ["Signaux", "Point (court) et trait (long)"],
            ["Plus court", "E (•) et T (−)"],
            ["Détresse", "SOS : • • • − − − • • •"],
        ],
        url: "https://fr.wikipedia.org/wiki/Code_Morse_international",
    },
};

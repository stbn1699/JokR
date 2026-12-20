import type {MastermindGuess} from "../../Models/mastermind.model.ts";
import type {CoachStep, GameLessons} from "./useLessonCoach.tsx";

// Leçons du Mastermind (combinaisons et essais déjà joués dans backend/src/utils/gridLessons.ts, qui vérifie aussi ce
// que disent les bulles). Cases mises en avant : numéros des lignes du plateau, à partir de 0.

type MastermindState = { guesses: MastermindGuess[] };

const tried = (count: number) => (s: MastermindState) => s.guesses.length >= count;
// l'essai de la ligne `row` est bien celui que la bulle proposait
const was = (s: MastermindState, row: number, colors: string) => s.guesses[row]?.colors.join("") === colors;
const finish = (text: string | ((s: MastermindState) => string)): CoachStep<MastermindState> => ({text, done: () => false});

export const MASTERMIND_LESSONS: GameLessons<MastermindState> = {
    titles: ["Les deux nombres", "Comparer deux essais", "Les couleurs en double"],
    steps: level => {
        if (level === 1) {
            return [
                {text: "Bienvenue dans Mastermind ! Une combinaison de 3 pions est cachée : à toi de retrouver les bonnes couleurs, dans le bon ordre."},
                {text: "Pour commencer, choisis Blanc, Vert, Bleu, puis valide.", done: tried(1)},
                {
                    text: s => (was(s, 0, "012")
                        ? "Deux nombres s'affichent. Le noir, 1 : un pion est de la bonne couleur, à la bonne place. Le blanc, 1 : un autre a la bonne couleur, mais pas à sa place."
                        : "Deux nombres s'affichent. Le noir compte les pions de la bonne couleur à la bonne place ; le blanc, ceux de la bonne couleur mais mal placés."),
                    lit: [0], button: "Compris",
                },
                finish(s => (was(s, 0, "012")
                    ? "Un indice : le bleu est déjà à sa place, et il n'y a pas de blanc. Où va le vert ? Et quelle couleur reste-t-il à trouver ?"
                    : "À toi : sers-toi de ces deux nombres pour choisir ton prochain essai.")),
            ];
        }
        if (level === 2) {
            return [
                {text: "Leçon 2 : comparer deux essais. Ici, trois essais sont déjà joués, et un seul pion change de l'un à l'autre."},
                {text: "À droite, le rouge devient vert, et on passe de 1 à 2 bien placés : le vert est donc à sa place.", lit: [0, 1], button: "Je vois"},
                {
                    text: "À gauche, le bleu devient rouge, et on perd un bien placé : le bleu était donc à sa place. Il ne reste rien pour le blanc : il n'est pas dans la combinaison.",
                    lit: [1, 2], button: "Je vois",
                },
                finish("À toi ! Garde le bleu à gauche et le vert à droite, puis cherche le pion du milieu : ni blanc, ni rouge."),
            ];
        }
        return [
            {text: "Leçon 3 : les couleurs en double. Une même couleur peut revenir plusieurs fois."},
            {
                text: "Les quatre couleurs sont essayées une fois chacune, mais 1 + 2 ne fait que 3. Une couleur manque, donc une autre est là deux fois !",
                lit: [0], button: "Je vois",
            },
            {text: "Est-ce le rouge ? Mets du rouge partout, puis valide.", done: tried(2)},
            {
                text: s => (was(s, 1, "3333")
                    ? "2 bien placés : il y a exactement deux rouges. Où sont-ils ? Essaie Rouge, Rouge, Blanc, Blanc."
                    : "Une couleur posée partout donne son nombre exact de pions. Continue avec un deuxième essai."),
                done: tried(3),
            },
            finish(s => (was(s, 1, "3333") && was(s, 2, "3300")
                ? "2 bien placés, aucun mal placé : les deux rouges sont au début, et il n'y a pas de blanc. Pour la fin, regarde le premier essai : un seul pion y est bien placé."
                : "À toi ! Compte les pions de chaque couleur, et pense aux doubles.")),
        ];
    },
};

import {useEffect, useRef} from "react";
import {sound} from "../../Services/sound.ts";

export const GRID_HAS_ERRORS = "La grille est remplie mais un coup enfreint une règle.";

type AutoValidateOptions = {
    // Contenu de la grille (texte) quand elle est entièrement remplie, null sinon
    filledKey: string | null;
    playing: boolean;
    // Règles enfreintes vues dans le navigateur (mêmes règles que « Montrer les coups interdits »)
    hasErrors: boolean;
    submit: () => Promise<void>;
    setNotice: (message: string | null) => void;
};

/**
 * Valide la partie toute seule dès que la grille est remplie (plus de bouton Valider).
 * Vérifié à chaque modification de la grille : la grille complète part tout de suite au serveur.
 *
 * - Grille remplie sans erreur : envoyée au serveur, une seule fois par grille
 * - Grille remplie avec une règle enfreinte : rien n'est envoyé, un message le signale
 * - Grille de nouveau incomplète : le message disparaît
 */
export function useAutoValidate({filledKey, playing, hasErrors, submit, setNotice}: AutoValidateOptions) {
    const lastKeyRef = useRef<string | null>(null);
    const busyRef = useRef(false);
    const submitRef = useRef(submit);
    const noticeRef = useRef(setNotice);

    useEffect(() => {
        submitRef.current = submit;
        noticeRef.current = setNotice;
    });

    useEffect(() => {
        if (filledKey === null) {
            if (lastKeyRef.current !== null) {
                lastKeyRef.current = null;
                noticeRef.current(null);
            }
            return;
        }
        if (!playing || filledKey === lastKeyRef.current) return;

        if (busyRef.current) return;
        lastKeyRef.current = filledKey;
        if (hasErrors) {
            noticeRef.current(GRID_HAS_ERRORS);
            sound.game("error");
            return;
        }
        busyRef.current = true;
        void submitRef.current().finally(() => {
            busyRef.current = false;
        });
    }, [filledKey, playing, hasErrors]);
}

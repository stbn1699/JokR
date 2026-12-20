import {useCallback} from "react";
import {useLocation, useNavigate, useSearchParams} from "react-router-dom";
import {useNarrowScreen} from "../../Services/useSmallScreen.ts";

/*
 * Objet regardé dans un rayon, gardé dans l'adresse (?objet=<id>).
 * Ordinateur : sa fiche est toujours à droite, le choisir remplace l'adresse.
 * Téléphone : sa fiche s'ouvre par-dessus la page ; l'ouvrir ajoute une étape à l'historique, le bouton « retour »
 * du téléphone referme donc la fiche au lieu de quitter le rayon.
 */
export function useShownItem() {
    const narrow = useNarrowScreen();
    const navigate = useNavigate();
    const {state} = useLocation();
    const [search] = useSearchParams();
    const shown = search.get("objet");
    const opened = (state as { sheet?: boolean } | null)?.sheet === true;

    const show = useCallback((id: string) => {
        void navigate({search: `?objet=${encodeURIComponent(id)}`}, narrow ? {state: {sheet: true}} : {replace: true});
    }, [navigate, narrow]);

    const close = useCallback(() => {
        // ouverte depuis ce rayon : on revient en arrière ; arrivé directement dessus (« À la une ») : on reste ici
        if (opened) void navigate(-1);
        else void navigate({search: ""}, {replace: true});
    }, [navigate, opened]);

    return {narrow, shown, show, close};
}

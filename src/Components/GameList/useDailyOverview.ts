import {useEffect, useState} from "react";
import {dailyService} from "../../Services/daily.service.ts";
import type {DailyOverview} from "../../Models/daily.model.ts";
import {useAuth} from "../../Context/authContext.ts";
import {useDailyRefresh} from "../PuzzleUI/useDailyRefresh.ts";

/**
 * Défis du jour et résultats du joueur connecté (accueil).
 * Rechargés à la connexion / déconnexion et tout seuls après minuit (nouveaux défis).
 * undefined pendant le premier chargement ; null si le serveur ne répond pas (l'accueil s'affiche sans les défis).
 * Pendant un rechargement, les défis précédents restent affichés.
 */
export function useDailyOverview(): DailyOverview | null | undefined {
    const {userId} = useAuth();
    const [overview, setOverview] = useState<DailyOverview | null | undefined>(undefined);
    const dayTick = useDailyRefresh(overview?.nextInMs, overview ? !overview.ready : false);

    useEffect(() => {
        const controller = new AbortController();
        dailyService.overview(controller.signal)
            .then(setOverview)
            .catch((err) => {
                if (err?.name !== "AbortError") setOverview(null);
            });
        return () => controller.abort();
    }, [userId, dayTick]);

    return overview;
}

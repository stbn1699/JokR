import type {SeasonsRepository} from "../repository/Seasons.repository.js";
import {dailyDate, nextDailyChange} from "../utils/dailyDate.js";

/*
 * Fin des saisons : au démarrage du serveur, puis chaque jour à minuit (heure de Paris), les récompenses du passe
 * que les joueurs n'ont pas récupérées avant la fin de la saison leur sont données, avec une notification
 * (SeasonsRepository.settleEnded). Sans effet quand tout est déjà donné.
 */

// Nouvel essai si la base est indisponible
const RETRY_DELAY_MS = 60 * 1000;

export function startSeasonScheduler(repo: SeasonsRepository, log: (msg: string) => void = console.log) {
    let timer: NodeJS.Timeout | undefined;

    const schedule = (delayMs: number) => {
        timer = setTimeout(() => void run(), delayMs);
        // N'empêche pas le processus de s'arrêter
        timer.unref();
    };

    const run = async () => {
        try {
            const served = await repo.settleEnded(dailyDate());
            if (served) log(`Fin de saison : récompenses oubliées données à ${served} joueur(s)`);
        } catch (err) {
            console.error("Échec de la remise des récompenses de fin de saison, nouvel essai dans 1 min", err);
            schedule(RETRY_DELAY_MS);
            return;
        }
        // Prochain passage : minuit (+1 s de marge pour être sûr d'avoir changé de jour)
        schedule(nextDailyChange().getTime() - Date.now() + 1000);
    };

    void run();
    return () => clearTimeout(timer);
}

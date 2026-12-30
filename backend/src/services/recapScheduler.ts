import type {RecapRepository} from "../repository/Recap.repository.js";
import {dailyDate, nextDailyChange} from "../utils/dailyDate.js";
import {recapInMenu} from "../utils/recap.js";

/*
 * Annonce du récap de l'année (voir utils/recap.ts) : au démarrage du serveur, puis chaque jour à minuit (heure de
 * Paris), une notification « Ton récap est prêt » à chaque joueur qui a joué dans l'année. Le 1er janvier en temps
 * normal ; plus tard en janvier si le serveur était arrêté. Une seule par joueur : sans effet ensuite.
 */

// Nouvel essai si la base est indisponible
const RETRY_DELAY_MS = 60 * 1000;

export function startRecapScheduler(repo: Pick<RecapRepository, "announce">, log: (msg: string) => void = console.log) {
    let timer: NodeJS.Timeout | undefined;

    const schedule = (delayMs: number) => {
        timer = setTimeout(() => void run(), delayMs);
        // N'empêche pas le processus de s'arrêter
        timer.unref();
    };

    const run = async () => {
        try {
            if (recapInMenu(dailyDate())) {
                const sent = await repo.announce();
                if (sent) log(`Récap de l'année : ${sent} joueur(s) prévenu(s)`);
            }
        } catch (err) {
            console.error("Échec de l'annonce du récap, nouvel essai dans 1 min", err);
            schedule(RETRY_DELAY_MS);
            return;
        }
        // Prochain passage : minuit (+1 s de marge pour être sûr d'avoir changé de jour)
        schedule(nextDailyChange().getTime() - Date.now() + 1000);
    };

    void run();
    return () => clearTimeout(timer);
}

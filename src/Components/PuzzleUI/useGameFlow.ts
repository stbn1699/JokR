import {useRef, useState} from "react";
import {sound, useSoundScene} from "../../Services/sound.ts";
import {useAuth} from "../../Context/authContext.ts";
import type {Progress} from "../SuccessPopup/SuccessPopup.tsx";
import type {WinResult} from "../../Models/gameResult.model.ts";
import {rewardFx} from "../../Services/rewardFx.ts";
import {useActivity} from "../../Services/useActivity.ts";
import {currentSeason} from "../../Services/seasons.ts";
import {loadGame} from "./savedGame.ts";
import {useServerClock} from "./useServerClock.ts";

export type ValidationResult =
    | { ok: true; result: WinResult }
    | { ok: false; message: string };

export type Victory = {
    xpAwarded: number | null;
    creditsAwarded: number | null;
    // Gains multipliés (défi du jour : 2)
    rewardMultiplier: number;
    before: Progress | null;
    durationMs: number;
    personalBest: boolean;
    daily: WinResult["daily"] | null;
    // Mode Niveaux : niveau réussi (absent hors niveaux)
    level: WinResult["level"] | null;
    // Flamme après cette victoire
    streak: WinResult["streak"] | null;
};

// Chrono de la partie : démarré à la génération (ou à la reprise), figé pendant la validation, arrêté à la victoire
export type Clock = { startedAt: number | null; finalMs: number | null };

/**
 * Déroulé d'une partie, commun aux jeux de grille :
 * popup de paramètres → génération → validation → popup de victoire → nouvelle partie.
 *
 * - generate(fn) : ferme la popup de paramètres, lance la génération (fn renvoie une erreur ou null)
 *   puis démarre le chrono
 * - resume(elapsedMs, gameId) : ferme la popup et reprend le chrono d'une partie déjà commencée (ou lance un défi)
 * - submit(fn) : valide la grille ; en cas d'échec, le message s'affiche dans `notice`
 *   (`validating` est vrai pendant que le serveur vérifie)
 * - stop() : arrête le chrono d'une partie perdue
 * - newGame() : rouvre la popup de paramètres, sans recharger la page
 *
 * La partie en cours est déclarée pour les mises à jour (useActivity) : l'administrateur voit qui joue, et le
 * joueur a le temps de finir sa grille. `challenge` : défi du jour, rejoué ou d'un ami.
 */
export function useGameFlow(gameCode: string, challenge = false) {
    const {isLoggedIn, level, xp, credits, season, refresh} = useAuth();

    const [showSettings, setShowSettings] = useState(true);
    const [notice, setNotice] = useState<string | null>(null);
    const [victory, setVictory] = useState<Victory | null>(null);
    const [clock, setClock] = useState<Clock>({startedAt: null, finalMs: null});
    const [validating, setValidating] = useState(false);

    // Partie en cours (déclarée pour les mises à jour : l'onglet passe sur l'écran de mise à jour une fois
    // la grille validée, voir Services/maintenance.ts) ; elle continue pendant la validation
    const playingSince = clock.startedAt !== null && victory === null && !showSettings ? clock.startedAt : null;
    useActivity({page: "puzzle", gameCode, challenge, startedAt: playingSince});
    // Sons du jeu (kit du jeu, même sur une page dont l'adresse ne le dit pas : niveau de saison, défi d'ami)
    useSoundScene(gameCode);
    // Temps compté par le serveur. Partie libre qui vient d'être générée : son identifiant est dans sa sauvegarde
    const gameId = useRef<string | null>(null);
    const over = useRef(false);
    useServerClock(playingSince !== null, () => gameId.current ?? loadGame(gameCode)?.gameId ?? null, over, setClock);

    const generate = async (run: () => Promise<string | null>) => {
        setShowSettings(false);
        setVictory(null);
        setNotice(null);
        setClock({startedAt: null, finalMs: null});
        gameId.current = null;
        over.current = false;
        const error = await run();
        if (error) {
            setNotice(error);
            sound.game("error");
        } else {
            setClock({startedAt: Date.now(), finalMs: null});
            sound.game("start");
        }
    };

    const resume = (elapsedMs: number, id: string) => {
        gameId.current = id;
        over.current = false;
        setShowSettings(false);
        setVictory(null);
        setNotice(null);
        setClock({startedAt: Date.now() - elapsedMs, finalMs: null});
    };

    const submit = async (run: () => Promise<ValidationResult>) => {
        setNotice(null);
        // Progression avant la victoire, pour animer la barre d'XP : pendant une saison, celle du niveau de saison
        const inSeason = season && season.id === currentSeason()?.id;
        const before = isLoggedIn ? {level, xp, season: inSeason ? {xp: season.xp} : null} : null;

        // Chrono figé pendant que le serveur vérifie : c'est lui qui mesure le temps officiel, inutile de
        // voir les secondes défiler si la réponse tarde (il repart si la grille est refusée)
        setClock(c => (c.startedAt !== null && c.finalMs === null ? {...c, finalMs: Math.max(0, Date.now() - c.startedAt)} : c));
        const unfreeze = () => setClock(c => ({...c, finalMs: null}));

        setValidating(true);
        let outcome: ValidationResult;
        try {
            outcome = await run();
        } catch (err) {
            unfreeze();
            throw err;
        } finally {
            setValidating(false);
        }
        if (!outcome.ok) {
            unfreeze();
            setNotice(outcome.message);
            sound.game("error");
            return;
        }

        const {result} = outcome;
        over.current = true;
        // Le temps officiel est celui mesuré par le serveur
        setClock(c => ({...c, finalMs: result.durationMs}));
        // Met à jour niveau / XP dans le header, qui garde les anciennes valeurs jusqu'à
        // l'arrivée des particules (fermeture de la popup de victoire)
        if (result.xp !== undefined) {
            rewardFx.hold({level, xp, credits});
            void refresh();
        }
        setVictory({
            xpAwarded: result.xp ?? null,
            creditsAwarded: result.credits ?? null,
            rewardMultiplier: result.rewardMultiplier ?? 1,
            before: result.xp !== undefined ? before : null,
            durationMs: result.durationMs,
            personalBest: result.personalBest === true,
            daily: result.daily ?? null,
            level: result.level ?? null,
            streak: result.streak ?? null,
        });
    };

    // Temps de pénalité (ex. mine du Démineur au défi du jour) : le chrono avance d'un coup
    const penalty = (ms: number) => {
        sound.game("error");
        setClock(c => (c.startedAt !== null && c.finalMs === null ? {...c, startedAt: c.startedAt - ms} : c));
    };

    // Partie perdue (ex. mine du Démineur) : le chrono s'arrête, pas de victoire
    const stop = () => {
        over.current = true;
        sound.game("lose");
        setClock(c => (c.startedAt !== null && c.finalMs === null ? {...c, finalMs: Math.max(0, Date.now() - c.startedAt)} : c));
    };

    const newGame = () => {
        setVictory(null);
        setNotice(null);
        setShowSettings(true);
    };

    return {
        showSettings,
        notice,
        clearNotice: () => setNotice(null),
        setNotice,
        victory,
        validating,
        clock,
        generate,
        resume,
        submit,
        stop,
        penalty,
        newGame,
    };
}

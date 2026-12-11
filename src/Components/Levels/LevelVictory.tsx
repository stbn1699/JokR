/**
 * Mode Niveaux d'un jeu de puzzle (niveaux après le tutoriel guidé) : popup de victoire d'un niveau
 * (« Niveau suivant », ou la carte et une grille aléatoire après le dernier niveau), et progression d'un·e invité·e
 * gardée dans ce navigateur. Le jeu charge la grille avec levelsService.start et la valide comme une partie normale :
 * le serveur enregistre le niveau, et ne donne l'XP qu'à la première réussite.
 * Leçon du tutoriel guidé (jeux dont la leçon se joue dans le jeu lui-même) : la popup de fin de leçon des tutoriels
 * des jeux d'origine (LessonFrame.tsx), avec ses confettis.
 */

import {useEffect} from "react";
import {useNavigate} from "react-router-dom";
import {useAuth} from "../../Context/authContext.ts";
import {rememberGuestLevel} from "../../Services/levels.service.ts";
import {SuccessPopup} from "../SuccessPopup/SuccessPopup.tsx";
import type {Victory} from "../PuzzleUI/useGameFlow.ts";
import {levelName, worldOpenedBy} from "./worlds.ts";
import {LessonDonePopup} from "./LessonFrame.tsx";
import {confetti} from "../Confetti/Confetti.tsx";
import {SEASON_LEVELS_PATH} from "./levelTarget.ts";
import {SEASON_PATH} from "../../Services/season.service.ts";
import {levelShare} from "../../Services/share.ts";
import {BOSS_CHEST_CREDITS} from "../../../backend/src/utils/seasonLevels.ts";

// Niveau de saison joué (voir backend/src/utils/seasonLevels.ts) : sa place, son monde, et si c'est le boss
export type SeasonLevelInfo = { id: string; slot: number; world: number; index: number; boss: boolean };

// Numéro du niveau joué, et nombre de niveaux / du tutoriel (null tant qu'inconnus) ; season : niveau de saison
export type LevelInfo = { count: number | null; tutorial: number | null; season?: SeasonLevelInfo };

type Props = {
    gameCode: string;
    gameName: string;
    // « au Coloria », « aux Tuyaux » (fin du tutoriel : « tu sais maintenant jouer aux Tuyaux »)
    playName?: string;
    level: number;
    info: LevelInfo | undefined;
    victory: Victory | null;
};

export default function LevelVictory({gameCode, gameName, playName, level, info, victory}: Props) {
    const navigate = useNavigate();
    const {isLoggedIn, adminMode} = useAuth();
    const map = `/niveaux/${gameCode}`;
    const isLast = info?.count !== null && info?.count !== undefined && level >= info.count;
    // dernier niveau d'un monde : pas de « Niveau suivant », on part fêter le nouveau monde sur la carte
    const opened = worldOpenedBy(level, info?.count);
    // leçon du tutoriel guidé (jeux dont la leçon se joue dans le jeu lui-même)
    const tutorial = info?.tutorial ?? null;
    const lesson = tutorial !== null && level <= tutorial;
    const tutorialDone = lesson && level === tutorial;

    useEffect(() => {
        if (victory && !isLoggedIn && !info?.season) rememberGuestLevel(gameCode, level);
    }, [victory, isLoggedIn, gameCode, level, info?.season]);

    useEffect(() => {
        if (victory && lesson) confetti();
    }, [victory, lesson]);

    if (!victory) return null;
    // niveau de saison : retour à la carte des niveaux de saison ; le boss rapporte double, plus le coffre
    const season = info?.season;
    if (season) {
        const firstWin = victory.xpAwarded !== undefined;
        return (
            <SuccessPopup gameName={gameName} gameCode={gameCode} xpAwarded={victory.xpAwarded} creditsAwarded={victory.creditsAwarded}
                          rewardMultiplier={season.boss ? 2 : 1} streak={victory.streak} before={victory.before}
                          durationMs={victory.durationMs} personalBest={victory.personalBest}
                          title={season.boss ? `Boss du monde ${season.world} battu !` : `Monde ${season.world} - Niveau ${season.index} réussi !`}
                          subtitle={season.boss && firstWin
                              ? `Gains doublés et un coffre de ${BOSS_CHEST_CREDITS} crédits.${season.world < 10 ? ` Le monde ${season.world + 1} est ouvert !` : ""}`
                              : "Bien joué, la grille est résolue."}
                          noXpNote={adminMode ? "Mode admin : rien n'est enregistré." : "Niveau déjà réussi : l'XP et les crédits ne sont donnés qu'à la première réussite."}
                          onNewGame={() => navigate(SEASON_LEVELS_PATH, {state: {from: season.slot}})}
                          newGameLabel="Niveaux de saison"
                          back={{to: SEASON_PATH, label: "Passe de saison", short: "Passe"}}/>
        );
    }
    if (lesson) {
        return <LessonDonePopup gameCode={gameCode} playName={playName ?? `à ${gameName}`} level={level} tutorial={tutorial}
                                xp={victory.xpAwarded} tutorialDone={tutorialDone}/>;
    }
    return (
        <SuccessPopup gameName={gameName} gameCode={gameCode} xpAwarded={victory.xpAwarded} creditsAwarded={victory.creditsAwarded}
                      rewardMultiplier={1} streak={victory.streak} before={victory.before}
                      durationMs={victory.durationMs} personalBest={victory.personalBest}
                      title={`${levelName(level)} réussi !`} subtitle="Bien joué, la grille est résolue."
                      noXpNote={adminMode ? "Mode admin : rien n'est enregistré." : isLoggedIn ? "Niveau déjà réussi : l'XP et les crédits ne sont donnés qu'à la première réussite." : undefined}
                      onNewGame={isLast ? () => navigate(map)
                          : opened !== null ? () => navigate(map, {state: {worldOpened: opened}})
                              : () => navigate(`${map}/${level + 1}`)}
                      newGameLabel={isLast ? "Carte des niveaux" : opened !== null ? "Monde suivant" : "Niveau suivant"}
                      extraAction={isLast ? {label: "Grille aléatoire", onClick: () => navigate(`/playgame/${gameCode}`)} : undefined}
                      share={player => levelShare(gameCode, gameName, level, player)}
                      back={{to: map, label: "Carte des niveaux", short: "Carte"}}/>
    );
}

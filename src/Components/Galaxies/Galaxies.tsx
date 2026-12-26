/**
 * Composant Galaxies (Tentai Show) - découper la grille en galaxies symétriques autour de leur point
 *
 * - À l'ouverture : popup de paramètres (taille de grille, murs déjà tracés en aide, XP gagnée)
 * - Plateau : un appui près du trait entre deux cases pose ou retire un mur ;
 *   une galaxie terminée se colore toute seule
 * - Panneau de gauche : galaxies terminées, et comment jouer
 * - Panneau de droite : chrono, annuler / rétablir, erreurs et rappel des règles
 * - Découpage terminé : validé automatiquement par le serveur
 */

import "../PuzzleUI/PuzzleLayout.scss";
import {GridSkeleton, SkeletonLabel} from "../PuzzleUI/GridSkeleton.tsx";
import Loader from "../Loader/Loader.tsx";
import "./Galaxies.scss";
import {SuccessPopup} from "../SuccessPopup/SuccessPopup.tsx";
import GameNotice from "../PuzzleUI/GameNotice.tsx";
import GameToolbar from "../PuzzleUI/GameToolbar.tsx";
import GameTimer from "../PuzzleUI/GameTimer.tsx";
import HistoryButtons from "../PuzzleUI/HistoryButtons.tsx";
import {useUndoShortcuts} from "../PuzzleUI/useMoveHistory.ts";
import ErrorsToggle from "../PuzzleUI/ErrorsToggle.tsx";
import {useShowErrors} from "../PuzzleUI/useShowErrors.ts";
import {useGameFlow} from "../PuzzleUI/useGameFlow.ts";
import {useAutoValidate} from "../PuzzleUI/useAutoValidate.ts";
import {useResumableGame} from "../PuzzleUI/savedGame.ts";
import {useDailyGame} from "../PuzzleUI/useDailyGame.ts";
import DailyDonePopup from "../PuzzleUI/DailyDonePopup.tsx";
import {dailyService, formatDailyDate} from "../../Services/daily.service.ts";
import {challengeService} from "../../Services/challenge.service.ts";
import LevelVictory, {type LevelInfo} from "../Levels/LevelVictory.tsx";
import {levelsService} from "../../Services/levels.service.ts";
import {DAILY_REWARD_MULTIPLIER} from "../../Services/dailyGames.ts";
import {Link, useNavigate} from "react-router-dom";
import "../Levels/Levels.scss";
import {galaxiesService} from "../../Services/galaxies.service.ts";
import type {GalaxiesPuzzle} from "../../Models/galaxies.model.ts";
import {type SavedGalaxies, useGalaxiesGame} from "./useGalaxiesGame.ts";
import GalaxiesBoard from "./GalaxiesBoard.tsx";
import GalaxiesSettingsPopup from "./GalaxiesSettingsPopup.tsx";
import {levelLabel, levelMapName, levelMapPath, levelSaveKey} from "../Levels/levelTarget.ts";

type GalaxiesProps = {
    // Défi du jour : grille imposée, pas de popup de paramètres
    daily?: boolean;
    // Défi d'un jour passé, rejoué en partie normale (hors classement) : AAAA-MM-JJ
    replayDate?: string;
    // Défi d'un·e ami·e : sa grille, à faire à son tour (partie normale, hors classement)
    challengeId?: string;
    // Mode Niveaux : numéro du niveau (après le tutoriel guidé), nombre de niveaux et du tutoriel
    level?: number;
    levelInfo?: LevelInfo;
};

export default function Galaxies({daily = false, replayDate, challengeId, level, levelInfo}: GalaxiesProps) {
    const navigate = useNavigate();
    // Grille imposée : défi du jour, ou défi d'un jour passé rejoué
    const challenge = daily || replayDate !== undefined || challengeId !== undefined || level !== undefined;
    // Sauvegardes séparées (on peut avoir une partie libre et un défi en cours en parallèle)
    const saveKey = level ? levelSaveKey("GALAXIES", level, levelInfo) : challengeId ? `GALAXIES:challenge:${challengeId}` : replayDate ? `GALAXIES:replay:${replayDate}` : daily ? "GALAXIES:daily" : "GALAXIES";
    const game = useGalaxiesGame(saveKey);
    const flow = useGameFlow("GALAXIES", challenge);
    const {resumable, dismissResumable} = useResumableGame<SavedGalaxies, GalaxiesPuzzle>(saveKey, galaxiesService.getGame, !challenge);
    const dailyGame = useDailyGame<SavedGalaxies, GalaxiesPuzzle>({
        enabled: challenge,
        gameCode: "GALAXIES",
        saveKey,
        fetchStatus: galaxiesService.getGame,
        emptySave: gameId => ({gameId, walls: []}),
        start: level ? () => levelsService.start("GALAXIES", level, levelInfo)
            : challengeId ? () => challengeService.start(challengeId)
            : replayDate ? () => dailyService.replay("GALAXIES", replayDate) : undefined,
        onLoad: (puzzle, saved, elapsedMs) => {
            game.restore(puzzle, saved);
            flow.resume(elapsedMs, saved.gameId);
        },
    });
    // Grille vide à la taille choisie (ou celle du défi du jour), le temps que la vraie arrive
    const skeletonSize = game.loadingSize ?? dailyGame.loadingSize;
    const playing = !flow.showSettings && !flow.victory && !game.isGenerating;
    const [showErrors, setShowErrors] = useShowErrors();
    const analysis = game.analysis;
    const errorCount = analysis
        ? analysis.badWalls.size + analysis.strayWalls.size + analysis.regions.filter(r => r.status === "error").length
        : 0;
    const doneCount = analysis ? analysis.regions.filter(r => r.status === "valid").length : 0;
    const total = game.puzzle?.dots.length ?? 0;

    // Découpage terminé (chaque zone a un point et est symétrique) : validé tout seul,
    // sauf s'il reste un mur qui ne sépare rien (message d'erreur)
    const filledKey = analysis?.complete ? analysis.regionOf.join(",") + "|" + [...game.walls].sort((a, b) => a - b).join(",") : null;
    useAutoValidate({
        filledKey, playing, hasErrors: (analysis?.strayWalls.size ?? 0) > 0,
        submit: () => flow.submit(game.validate), setNotice: flow.setNotice,
    });
    useUndoShortcuts(game.undo, game.redo, playing);

    const handleResume = () => {
        if (!resumable) return;
        game.restore(resumable.grid, resumable.saved);
        flow.resume(resumable.elapsedMs, resumable.saved.gameId);
        dismissResumable();
    };

    const handleGenerate = (size: number, hints: number) => {
        dismissResumable();
        void flow.generate(() => game.generate(size, hints));
    };

    const rules = (
        <ul>
            <li>Découpe la grille en galaxies en traçant des murs entre les cases</li>
            <li>Chaque galaxie contient exactement un point</li>
            <li>Chaque galaxie est symétrique autour de son point : un demi-tour autour du point la laisse identique</li>
        </ul>
    );

    return (
        <div className="puzzle-layout galaxies">
            <GameToolbar
                gameName="Galaxies"
                label={level ? levelLabel(level, levelInfo) : daily ? <>Défi du jour <span className="daily-x2">×{DAILY_REWARD_MULTIPLIER}</span></>
                    : replayDate ? `Défi du ${formatDailyDate(replayDate)}` : challengeId ? "Défi d'un·e ami·e" : undefined}
                clock={flow.clock}
                canUndo={playing && game.canUndo} canRedo={playing && game.canRedo}
                onUndo={game.undo} onRedo={game.redo}
                onReset={game.reset} canReset={playing && game.hasInput}
                showErrors={showErrors} onToggleErrors={setShowErrors} errorCount={errorCount}
                rules={rules}
            />

            <div className="options">
                <h2 className="title">Galaxies</h2>
                {!challenge && (
                    <p className="queens-levels-link"><Link to="/niveaux/GALAXIES">Mode niveaux (avec tutoriel) →</Link></p>
                )}
                <p className="galaxies-progress">
                    {total > 0 ? <><strong>{doneCount}</strong> / {total} galaxies terminées</> : "–"}
                </p>
                <p className="digit-hint">
                    Touche le trait entre deux cases pour poser ou retirer un mur.
                    Une galaxie bien fermée se colore toute seule.
                </p>
            </div>

            <div className="game">
                {daily && (
                    <p className="daily-label">
                        Défi du jour{dailyGame.date ? ` · ${formatDailyDate(dailyGame.date)}` : ""}
                        <span className="daily-x2">XP et crédits ×{DAILY_REWARD_MULTIPLIER}</span>
                    </p>
                )}
                {replayDate && (
                    <p className="daily-label">Défi du {formatDailyDate(replayDate)} · hors classement</p>
                )}
                {challengeId && <p className="daily-label">Défi d'un·e ami·e · la même grille, à toi de jouer</p>}
                {level && (
                    <p className="daily-label level-label">
                        <Link to={levelMapPath("GALAXIES", levelInfo)}>{levelMapName(levelInfo)}</Link> · {levelLabel(level, levelInfo)}
                    </p>
                )}
                <h1 className="title">Galaxies</h1>
                {skeletonSize !== null ? <GridSkeleton size={skeletonSize}/>
                    : dailyGame.loading ? <Loader size="small" label="Chargement du défi…"/>
                    : game.puzzle && analysis && (
                    <GalaxiesBoard
                        puzzle={game.puzzle}
                        walls={game.walls}
                        hintWalls={game.hintWalls}
                        analysis={analysis}
                        disabled={!playing}
                        onToggleWall={game.toggleWall}
                        onPaintWall={game.paintWall}
                        onEndStroke={game.endStroke}
                        showErrors={showErrors}
                    />
                )}
                {/* Grille envoyée au serveur : il ne se passe pas « rien » */}
                {flow.validating && <SkeletonLabel label="Vérification…"/>}
            </div>

            <div className="actions">
                <h2 className="title">Actions</h2>
                <GameTimer clock={flow.clock}/>
                <HistoryButtons canUndo={playing && game.canUndo} canRedo={playing && game.canRedo}
                                onUndo={game.undo} onRedo={game.redo}
                                onReset={game.reset} canReset={playing && game.hasInput}/>
                <ErrorsToggle checked={showErrors} onChange={setShowErrors} count={errorCount}/>
                <GameNotice message={dailyGame.error ?? flow.notice} onClose={flow.clearNotice}/>

                <div className="rules">
                    <h3>Règles</h3>
                    {rules}
                    <p className="rules-keys">Clavier : flèches pour se déplacer, <kbd>Maj</kbd> + flèche pour poser
                        ou retirer le mur de ce côté</p>
                </div>
            </div>

            <GalaxiesSettingsPopup open={!challenge && flow.showSettings} onGenerate={handleGenerate}
                                   resume={resumable ? {elapsedMs: resumable.elapsedMs, onResume: handleResume} : undefined}/>

            {dailyGame.done && !level && <DailyDonePopup gameCode="GALAXIES" gameName="Galaxies" result={dailyGame.done}/>}

            {level !== undefined && <LevelVictory gameCode="GALAXIES" gameName="Galaxies" level={level} info={levelInfo} victory={flow.victory}/>}

            {flow.victory && level === undefined && (
                <SuccessPopup gameName="Galaxies" gameCode="GALAXIES" xpAwarded={flow.victory.xpAwarded} creditsAwarded={flow.victory.creditsAwarded}
                              rewardMultiplier={flow.victory.rewardMultiplier} streak={flow.victory.streak} before={flow.victory.before}
                              durationMs={flow.victory.durationMs} personalBest={flow.victory.personalBest}
                              daily={flow.victory.daily}
                              challengeId={challengeId}
                              defy={replayDate || challengeId ? undefined : daily ? "daily" : "free"}
                              onNewGame={challengeId ? () => navigate(`/playgame/GALAXIES`)
                                  : replayDate ? () => navigate("/defi")
                                  : daily ? () => navigate(`/playgame/GALAXIES`) : flow.newGame}
                              newGameLabel={replayDate ? "Autres défis" : daily || challengeId ? "Partie libre" : undefined}
                              back={replayDate ? null : daily ? "daily" : "home"}/>
            )}
        </div>
    );
}

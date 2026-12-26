/**
 * Boucle : tracer une seule boucle fermée qui passe par toutes les cases, sans traverser de mur.
 * On glisse pour dessiner, par morceaux si on veut ; glisser sur un trait existant l'efface.
 * Boucle complète : validée automatiquement par le serveur.
 */

import {type PointerEvent, useEffect, useMemo, useRef, useState} from "react";
import "../PuzzleUI/PuzzleLayout.scss";
import "./Boucle.scss";
import {SuccessPopup} from "../SuccessPopup/SuccessPopup.tsx";
import GameNotice from "../PuzzleUI/GameNotice.tsx";
import Loader from "../Loader/Loader.tsx";
import {type GridChallengeProps, useGridChallenge} from "../PuzzleUI/useGridChallenge.tsx";
import GameTimer from "../PuzzleUI/GameTimer.tsx";
import GameToolbar from "../PuzzleUI/GameToolbar.tsx";
import HistoryButtons from "../PuzzleUI/HistoryButtons.tsx";
import {SkeletonLabel} from "../PuzzleUI/GridSkeleton.tsx";
import {clearSavedGame, saveGame, useResumableGame} from "../PuzzleUI/savedGame.ts";
import {useAutoValidate} from "../PuzzleUI/useAutoValidate.ts";
import {useGameFlow} from "../PuzzleUI/useGameFlow.ts";
import {useUndoShortcuts} from "../PuzzleUI/useMoveHistory.ts";
import WordSettingsPopup from "../WordGames/WordSettingsPopup.tsx";
import {boucleService} from "../../Services/boucle.service.ts";
import type {BouclePuzzle} from "../../Models/boucle.model.ts";
import {cleanLinks, countLoops, fullCells, linkCells, solvedLoop, startStroke, type Stroke, strokeTo} from "./boucleRules.ts";
import {useLessonCoach} from "../Lessons/useLessonCoach.tsx";
import LessonSpots from "../Lessons/LessonSpots.tsx";
import {BOUCLE_LESSONS, BOUCLE_SOLUTIONS} from "../Lessons/boucleLessons.ts";
import {type BoucleRule, nextBoucleStep} from "../Lessons/boucleGuide.ts";

const CODE = "BOUCLE";

type Saved = { gameId: string; links: number[] };

const sameLinks = (a: readonly number[], b: readonly number[]) => {
    if (a.length !== b.length) return false;
    const set = new Set(a);
    return b.every(key => set.has(key));
};

export default function Boucle({daily = false, replayDate, challengeId, level, levelInfo}: GridChallengeProps = {}) {
    const flow = useGameFlow(CODE, daily || replayDate !== undefined || challengeId !== undefined || level !== undefined);
    const challenge = useGridChallenge<Saved, BouclePuzzle>({
        code: CODE, gameName: "Boucle", playName: "à Boucle", daily, replayDate, challengeId, level, levelInfo, lessonTitles: BOUCLE_LESSONS.titles,
        fetchStatus: boucleService.getGame,
        emptySave: gameId => ({gameId, links: []}),
        onLoad: (grid, saved, elapsedMs) => {
            restore(grid, saved);
            flow.resume(elapsedMs, saved.gameId);
        },
    });
    const {resumable, dismissResumable} = useResumableGame<Saved, BouclePuzzle>(challenge.saveKey, boucleService.getGame, !challenge.challenge);
    const [puzzle, setPuzzle] = useState<BouclePuzzle | null>(null);
    const [links, setLinks] = useState<number[]>([]);
    const [past, setPast] = useState<number[][]>([]);
    const [future, setFuture] = useState<number[][]>([]);
    const [stroke, setStroke] = useState<Stroke | null>(null);
    const strokeRef = useRef<Stroke | null>(null);
    const board = useRef<SVGSVGElement>(null);
    const gameId = useRef<string | null>(null);

    const playing = puzzle !== null && !flow.showSettings && !flow.victory;
    const shown = stroke?.links ?? links;
    const size = puzzle?.size ?? 0;
    const totalCells = size * size;
    const filled = size ? fullCells(shown, size) : 0;
    const loops = size ? countLoops(shown, size) : 0;
    const loop = useMemo(() => (puzzle && !stroke ? solvedLoop(puzzle, links) : null), [puzzle, links, stroke]);
    // leçon : déduction du guide (traits en pointillés) et techniques déjà faites (textes plus courts ensuite)
    const [seen, setSeen] = useState<ReadonlySet<BoucleRule>>(new Set());
    const guide = useMemo(() => (challenge.lesson && puzzle && level !== undefined ? nextBoucleStep(puzzle, links, BOUCLE_SOLUTIONS[level]) : null),
        [challenge.lesson, puzzle, links, level]);
    const coach = useLessonCoach(BOUCLE_LESSONS, level, challenge.lesson, puzzle ? {puzzle, step: guide, seen} : null, playing);
    const showGuide = guide !== null && coach.bubble !== null && !coach.locked;

    useEffect(() => {
        if (gameId.current) saveGame<Saved>(challenge.saveKey, {gameId: gameId.current, links});
    }, [links, challenge.saveKey]);

    const start = (next: BouclePuzzle, id: string, initial: number[]) => {
        gameId.current = id;
        setPuzzle(next);
        setLinks(initial);
        setPast([]);
        setFuture([]);
        strokeRef.current = null;
        setStroke(null);
    };

    const handleGenerate = (nextSize: number, walls: number) => {
        dismissResumable();
        void flow.generate(async () => {
            try {
                const {gameId: id, puzzle: next} = await boucleService.generate(nextSize, walls);
                start(next, id, []);
                return null;
            } catch (err) {
                return (err as Error).message || "Impossible de lancer la partie.";
            }
        });
    };

    // Partie sauvegardée (reprise ou défi) : grille de départ et saisies du joueur
    const restore = (grid: BouclePuzzle, saved: Saved) => {
        start(grid, saved.gameId, cleanLinks(grid, saved.links));
    };

    const handleResume = () => {
        if (!resumable) return;
        restore(resumable.grid, resumable.saved);
        flow.resume(resumable.elapsedMs, resumable.saved.gameId);
        dismissResumable();
    };

    const cellAt = (e: PointerEvent<SVGSVGElement>) => {
        const rect = board.current?.getBoundingClientRect();
        if (!rect || !puzzle) return null;
        const col = Math.floor((e.clientX - rect.left) / rect.width * puzzle.size);
        const row = Math.floor((e.clientY - rect.top) / rect.height * puzzle.size);
        if (row < 0 || col < 0 || row >= puzzle.size || col >= puzzle.size) return null;
        return row * puzzle.size + col;
    };

    const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
        if (!playing || e.button !== 0) return;
        const cell = cellAt(e);
        // leçon : seules les cases qui brillent répondent
        if (cell === null || !coach.allows(cell)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const next = startStroke(links, cell);
        strokeRef.current = next;
        setStroke(next);
    };

    const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
        const current = strokeRef.current;
        if (!current || !puzzle) return;
        const cell = cellAt(e);
        if (cell === null || cell === current.head || !coach.allows(cell)) return;
        const next = strokeTo(puzzle, current, cell);
        if (next !== current) {
            strokeRef.current = next;
            setStroke(next);
        }
    };

    const endStroke = () => {
        const current = strokeRef.current;
        if (!current) return;
        strokeRef.current = null;
        setStroke(null);
        if (sameLinks(current.links, links)) return;
        if (guide && (guide.rule === "wrong" ? !current.links.includes(guide.links[0]!) : guide.links.every(key => current.links.includes(key)))) {
            setSeen(previous => new Set(previous).add(guide.rule));
        }
        setPast(p => [...p, links]);
        setFuture([]);
        setLinks(current.links);
    };

    const undo = () => {
        const previous = past[past.length - 1];
        if (!previous) return;
        setPast(p => p.slice(0, -1));
        setFuture(f => [links, ...f]);
        setLinks(previous);
    };
    const redo = () => {
        const [next, ...rest] = future;
        if (!next) return;
        setFuture(rest);
        setPast(p => [...p, links]);
        setLinks(next);
    };
    const reset = () => {
        setPast(p => [...p, links]);
        setFuture([]);
        setLinks([]);
    };
    useUndoShortcuts(undo, redo, playing);

    useAutoValidate({
        filledKey: loop ? [...links].sort((a, b) => a - b).join(",") : null,
        playing,
        hasErrors: false,
        setNotice: flow.setNotice,
        submit: () => flow.submit(async () => {
            if (!gameId.current || !loop) return {ok: false, message: "Lance une partie avant de valider."};
            try {
                const result = await boucleService.validate(gameId.current, loop);
                gameId.current = null;
                clearSavedGame(challenge.saveKey);
                return {ok: true, result};
            } catch (err) {
                return {ok: false, message: (err as Error).message || "La validation a échoué, réessaie."};
            }
        }),
    });

    const canUndo = playing && past.length > 0;
    const canRedo = playing && future.length > 0;
    const center = (cell: number) => ({x: cell % size + 0.5, y: Math.floor(cell / size) + 0.5});
    const linkedCells = useMemo(() => new Set(shown.flatMap(key => (size ? linkCells(key, size) : []))), [shown, size]);

    const rules = (
        <ul>
            <li>Trace une seule boucle fermée</li>
            <li>Elle passe par toutes les cases, une seule fois</li>
            <li>Elle avance de case en case, sans diagonale</li>
            <li>Elle ne traverse jamais un mur</li>
        </ul>
    );

    return (
        <div className={`puzzle-layout boucle ${challenge.layoutClass}`}>
            <GameToolbar gameName="Boucle" label={challenge.toolbarLabel} clock={flow.clock} canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo}
                         onReset={reset} canReset={playing && links.length > 0}
                         rules={rules}/>

            <div className="options">
                <h2 className="title">Boucle</h2>
                <p className="boucle-progress">
                    {puzzle ? <><strong>{filled}</strong> / {totalCells} cases</> : "–"}
                </p>
                {loops > 1 && <p className="boucle-warning" role="status">{loops} boucles : il n'en faut qu'une</p>}
                <p className="digit-hint">Glisse de case en case pour tracer, par morceaux si tu veux, puis raccorde-les.</p>
                <p className="digit-hint">Glisse sur un trait pour l'effacer.</p>
            </div>

            <div className="game">
                {challenge.banner}
                <h1 className="title">Boucle</h1>
                {challenge.loading && <Loader size="small" label={challenge.loadingLabel}/>}
                {puzzle && (
                    <svg ref={board} className={`boucle-board ${stroke ? "drawing" : ""} ${loop ? "closed" : ""} ${coach.locked ? "lesson-locked" : ""}`}
                         viewBox={`0 0 ${size} ${size}`} role="application" aria-label="Plateau : glisse de case en case pour tracer la boucle"
                         onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endStroke} onPointerCancel={endStroke}>
                        {Array.from({length: size - 1}, (_, i) => (
                            <g key={i} className="boucle-grid">
                                <line x1={i + 1} y1={0} x2={i + 1} y2={size}/>
                                <line x1={0} y1={i + 1} x2={size} y2={i + 1}/>
                            </g>
                        ))}

                        {Array.from({length: totalCells}, (_, cell) => !linkedCells.has(cell) && (
                            <circle key={cell} className="boucle-dot" cx={center(cell).x} cy={center(cell).y} r={0.07}/>
                        ))}

                        {shown.map(key => {
                            const [a, b] = linkCells(key, size);
                            const [from, to] = [center(a), center(b)];
                            return <line key={key} className="boucle-link" x1={from.x} y1={from.y} x2={to.x} y2={to.y}/>;
                        })}

                        {puzzle.walls.map(([a, b]) => {
                            const row = Math.floor(a / size), col = a % size;
                            return b - a === 1
                                ? <line key={`${a}-${b}`} className="boucle-wall" x1={col + 1} y1={row} x2={col + 1} y2={row + 1}/>
                                : <line key={`${a}-${b}`} className="boucle-wall" x1={col} y1={row + 1} x2={col + 1} y2={row + 1}/>;
                        })}
                        <LessonSpots size={size} lit={coach.lit}/>
                        {showGuide && (
                            <g className="boucle-guide" aria-hidden>
                                {guide.chain?.map(key => {
                                    const [from, to] = linkCells(key, size).map(center) as [{ x: number; y: number }, { x: number; y: number }];
                                    return <line key={`chain-${key}`} className="boucle-hint chain" x1={from.x} y1={from.y} x2={to.x} y2={to.y}/>;
                                })}
                                {guide.links.map(key => {
                                    const [from, to] = linkCells(key, size).map(center) as [{ x: number; y: number }, { x: number; y: number }];
                                    return <line key={key} className={`boucle-hint ${guide.rule === "wrong" ? "wrong" : ""}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y}/>;
                                })}
                                {guide.stuck !== undefined && <circle className="boucle-stuck" cx={center(guide.stuck).x} cy={center(guide.stuck).y} r={0.36}/>}
                                {guide.blocked !== null && (
                                    <path className="boucle-blocked" transform={`translate(${center(guide.blocked).x} ${center(guide.blocked).y})`}
                                          d="M-0.17 -0.17 L0.17 0.17 M0.17 -0.17 L-0.17 0.17"/>
                                )}
                            </g>
                        )}
                    </svg>
                )}
                {coach.bubble}
                {challenge.lesson && <GameNotice message={challenge.error ?? flow.notice} onClose={flow.clearNotice}/>}
                {flow.validating && <SkeletonLabel label="Vérification…"/>}
            </div>

            <div className="actions">
                <h2 className="title">Actions</h2>
                <GameTimer clock={flow.clock}/>
                <HistoryButtons canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo}
                                onReset={reset} canReset={playing && links.length > 0}/>
                <GameNotice message={challenge.error ?? flow.notice} onClose={flow.clearNotice}/>
                <div className="rules">
                    <h3>Règles</h3>
                    {rules}
                    <p className="rules-keys">Clavier : Ctrl+Z pour annuler, Ctrl+Y pour rétablir</p>
                </div>
            </div>

            <WordSettingsPopup open={flow.showSettings && !challenge.challenge} load={boucleService.getSettings} onGenerate={handleGenerate}
                               resume={resumable ? {elapsedMs: resumable.elapsedMs, onResume: handleResume} : undefined}
                               sizeLegend="Taille de la grille" sizeLabel={s => `${s}×${s}`}
                               amountLabel="Murs" easierWhenHigher/>

            {challenge.donePopup}

            {challenge.levelVictory(flow.victory)}

            {flow.victory && level === undefined && (
                <SuccessPopup gameName="Boucle" gameCode={CODE} xpAwarded={flow.victory.xpAwarded}
                              creditsAwarded={flow.victory.creditsAwarded} rewardMultiplier={flow.victory.rewardMultiplier}
                              before={flow.victory.before} durationMs={flow.victory.durationMs}
                              personalBest={flow.victory.personalBest} daily={flow.victory.daily}
                              streak={flow.victory.streak} {...challenge.victory(flow.newGame)}/>
            )}
        </div>
    );
}

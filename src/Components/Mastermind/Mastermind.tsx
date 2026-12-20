import {type CSSProperties, useEffect, useRef, useState} from "react";
import {FaBackspace} from "react-icons/fa";
import {type GridChallengeProps, useGridChallenge} from "../PuzzleUI/useGridChallenge.tsx";
import {type Clock, useGameFlow} from "../PuzzleUI/useGameFlow.ts";
import {useUndoShortcuts} from "../PuzzleUI/useMoveHistory.ts";
import {clearSavedGame, saveGame, useResumableGame} from "../PuzzleUI/savedGame.ts";
import WordGameShell from "../WordGames/WordGameShell.tsx";
import WordSettingsPopup from "../WordGames/WordSettingsPopup.tsx";
import {mastermindService} from "../../Services/mastermind.service.ts";
import type {MastermindPuzzle} from "../../Models/mastermind.model.ts";
import {colorForKey, type DraftRow, emptyRow, erase, isComplete, MASTERMIND_COLORS, pickPeg, placeColor} from "./mastermindRules.ts";
import {lessonClass, useLessonCoach} from "../Lessons/useLessonCoach.tsx";
import {MASTERMIND_LESSONS} from "../Lessons/mastermindLessons.ts";
import "./Mastermind.scss";
import {sound} from "../../Services/sound.ts";

const CODE = "MASTERMIND";

type Saved = { gameId: string };

const pegStyle = (color: number | null | undefined) =>
    (color === null || color === undefined ? undefined : {"--peg": MASTERMIND_COLORS[color]!.value} as CSSProperties);
const pegName = (color: number | null | undefined) => (color === null || color === undefined ? "vide" : MASTERMIND_COLORS[color]!.name.toLowerCase());

/**
 * Mastermind : trouver la combinaison de couleurs cachée en un nombre d'essais limité (niveaux : certains sont déjà joués).
 * Le serveur garde la combinaison et répond à chaque essai par deux nombres (bien placés, mal placés),
 * affichés à droite de la ligne ; il ne la révèle qu'à la fin de la partie.
 */
export default function Mastermind({daily = false, replayDate, challengeId, level, levelInfo}: GridChallengeProps = {}) {
    const flow = useGameFlow(CODE, daily || replayDate !== undefined || challengeId !== undefined || level !== undefined);
    const challenge = useGridChallenge<Saved, MastermindPuzzle>({
        code: CODE, gameName: "Mastermind", playName: "au Mastermind", daily, replayDate, challengeId, level, levelInfo, lessonTitles: MASTERMIND_LESSONS.titles,
        fetchStatus: mastermindService.getGame,
        emptySave: gameId => ({gameId}),
        onLoad: (grid, saved, elapsedMs) => {
            restore(grid, saved);
            flow.resume(elapsedMs, saved.gameId);
        },
    });
    const {resumable, dismissResumable} = useResumableGame<Saved, MastermindPuzzle>(challenge.saveKey, mastermindService.getGame, !challenge.challenge);
    const [puzzle, setPuzzle] = useState<MastermindPuzzle | null>(null);
    const [draft, setDraft] = useState<DraftRow>(emptyRow(4));
    // Annuler / Rétablir : uniquement sur la ligne en cours, un essai envoyé est définitif
    const [past, setPast] = useState<DraftRow[]>([]);
    const [future, setFuture] = useState<DraftRow[]>([]);
    const [secret, setSecret] = useState<number[] | null>(null);
    const [lostClock, setLostClock] = useState<Clock | null>(null);
    const [busy, setBusy] = useState(false);
    const [shake, setShake] = useState(0);
    const gameId = useRef<string | null>(null);

    const playing = puzzle !== null && !flow.showSettings && !flow.victory && secret === null;
    const coach = useLessonCoach(MASTERMIND_LESSONS, level, challenge.lesson, puzzle ? {guesses: puzzle.guesses} : null, playing);
    // leçon : pas de coup pendant une explication
    const canPlay = playing && !coach.locked;

    const resetDraft = (size: number) => {
        setDraft(emptyRow(size));
        setPast([]);
        setFuture([]);
    };

    const start = (next: MastermindPuzzle, id: string) => {
        gameId.current = id;
        setPuzzle(next);
        resetDraft(next.size);
        setSecret(null);
        setLostClock(null);
    };

    const handleGenerate = (size: number, colors: number) => {
        dismissResumable();
        void flow.generate(async () => {
            try {
                const {gameId: id, puzzle: next} = await mastermindService.generate(size, colors);
                start(next, id);
                saveGame<Saved>(challenge.saveKey, {gameId: id});
                return null;
            } catch (err) {
                return (err as Error).message || "Impossible de lancer la partie.";
            }
        });
    };

    // Partie sauvegardée (reprise ou défi) : la grille et les essais déjà faits
    const restore = (grid: MastermindPuzzle, saved: Saved) => {
        start(grid, saved.gameId);
        saveGame<Saved>(challenge.saveKey, {gameId: saved.gameId});
    };

    const handleResume = () => {
        if (!resumable) return;
        restore(resumable.grid, resumable.saved);
        flow.resume(resumable.elapsedMs, resumable.saved.gameId);
        dismissResumable();
    };

    const refuse = (message: string) => {
        sound.game("error");
        flow.setNotice(message);
        setShake(s => s + 1);
    };

    const changeDraft = (next: DraftRow) => {
        if (!canPlay || busy) return;
        if (next.pegs.every((p, i) => p === draft.pegs[i]) && next.cursor === draft.cursor) return;
        // un simple changement de pion choisi ne s'annule pas
        if (next.pegs.some((p, i) => p !== draft.pegs[i])) {
            const added = next.pegs.find((p, i) => p !== draft.pegs[i] && p !== null);
            if (added === undefined || added === null) sound.game("erase");
            else sound.game("peg", added);
            setPast(p => [...p, draft]);
            setFuture([]);
        }
        setDraft(next);
    };

    const submit = async () => {
        if (!canPlay || busy || !gameId.current) return;
        if (!isComplete(draft)) return refuse(`Choisis une couleur pour chacun des ${puzzle.size} pions.`);
        const colors = draft.pegs;
        if (puzzle.guesses.some(g => g.colors.every((c, i) => c === colors[i]))) return refuse("Tu as déjà essayé cette combinaison.");

        const id = gameId.current;
        setBusy(true);
        flow.clearNotice();
        try {
            const reply = await mastermindService.guess(id, colors);
            setPuzzle(p => p && {...p, guesses: [...p.guesses, {colors, placed: reply.placed, misplaced: reply.misplaced}]});
            resetDraft(colors.length);
            sound.game("feedback", reply.placed * 10 + reply.misplaced);
            if (reply.state === "won" && reply.result) {
                const result = reply.result;
                gameId.current = null;
                clearSavedGame(challenge.saveKey);
                await flow.submit(async () => ({ok: true, result}));
            } else if (reply.penaltyMs) {
                flow.penalty(reply.penaltyMs);
                flow.setNotice(`Essai en plus : +${Math.round(reply.penaltyMs / 1000)} s au chrono.`);
            } else if (reply.state === "lost") {
                gameId.current = null;
                clearSavedGame(challenge.saveKey);
                setSecret(reply.secret ?? []);
                window.setTimeout(() => sound.game("lose"), 700);
                const startedAt = flow.clock.startedAt;
                setLostClock({startedAt, finalMs: startedAt === null ? 0 : Date.now() - startedAt});
            }
        } catch (err) {
            refuse((err as Error).message || "Essai refusé, réessaie.");
        } finally {
            setBusy(false);
        }
    };

    // Clavier : 1 à 6 pour les couleurs, Retour arrière pour effacer, Entrée pour valider
    const latest = useRef({draft, puzzle, changeDraft, submit});
    useEffect(() => {
        latest.current = {draft, puzzle, changeDraft, submit};
    });
    useEffect(() => {
        if (!canPlay) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
            const {draft: row, puzzle: current, changeDraft: change, submit: send} = latest.current;
            if (e.key === "Enter") {
                e.preventDefault();
                void send();
            } else if (e.key === "Backspace") {
                e.preventDefault();
                change(erase(row));
            } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                const step = e.key === "ArrowLeft" ? -1 : 1;
                change({...row, cursor: (row.cursor + step + row.pegs.length) % row.pegs.length});
            } else {
                const color = colorForKey(e.key);
                if (color !== null && current && color < current.colors) change(placeColor(row, color));
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [canPlay]);

    const undo = () => {
        const previous = past[past.length - 1];
        if (previous === undefined || busy) return;
        setPast(p => p.slice(0, -1));
        setFuture(f => [draft, ...f]);
        setDraft(previous);
    };
    const redo = () => {
        const next = future[0];
        if (next === undefined || busy) return;
        setFuture(f => f.slice(1));
        setPast(p => [...p, draft]);
        setDraft(next);
    };
    useUndoShortcuts(undo, redo, playing);

    const used = puzzle?.guesses.length ?? 0;
    // défis : des essais en plus (avec du temps de pénalité) une fois les essais prévus épuisés
    const rows = puzzle ? Math.max(puzzle.maxAttempts, used + (playing ? 1 : 0)) : 0;
    // plateau plus haut que l'écran (essais en plus d'un défi, petit téléphone) : la ligne en cours reste visible
    const board = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = board.current;
        const current = el?.querySelector<HTMLElement>(".mm-row.current");
        if (!el || !current || el.scrollHeight <= el.clientHeight) return;
        el.scrollTo({top: current.offsetTop - el.clientHeight + current.offsetHeight + 8});
    }, [used, puzzle]);
    const palette = MASTERMIND_COLORS.slice(0, puzzle?.colors ?? MASTERMIND_COLORS.length);

    const rules = (
        <ul>
            <li>Trouve la combinaison de couleurs cachée en {puzzle?.maxAttempts ?? 10} essais</li>
            {level !== undefined && <li>Niveaux : les essais déjà joués au départ sont des indices</li>}
            <li>Une couleur peut revenir plusieurs fois</li>
            <li>À droite de chaque essai, le premier nombre compte les pions de la bonne couleur bien placés</li>
            <li>Le second compte les pions de la bonne couleur mais mal placés</li>
            <li>Clavier : 1 à 6 pour les couleurs, Retour arrière pour effacer, Entrée pour valider</li>
            <li>Défis : une fois les essais épuisés, chaque essai en plus ajoute 30 s au chrono</li>
        </ul>
    );

    return (
        <WordGameShell
            challenge={challenge} credit={null}
            className="mastermind" gameCode={CODE} gameName="Mastermind" flow={flow} clock={lostClock ?? flow.clock} rules={rules}
            info={puzzle ? (
                <>
                    <p className="mm-sizes"><strong>{puzzle.size}</strong> pions · <strong>{puzzle.colors}</strong> couleurs</p>
                    <p>Essai <strong>{playing ? used + 1 : used}</strong> / {puzzle.maxAttempts}</p>
                    <p className="mm-legend"><span className="mm-score placed" aria-hidden/> bien placés</p>
                    <p className="mm-legend"><span className="mm-score misplaced" aria-hidden/> mal placés</p>
                    <p className="word-hint">Choisis une couleur pour chaque pion, puis valide. Touche un pion pour le changer.</p>
                </>
            ) : <p>–</p>}
            history={{canUndo: playing && !busy && past.length > 0, canRedo: playing && !busy && future.length > 0, onUndo: undo, onRedo: redo}}
            settings={
                <WordSettingsPopup open={flow.showSettings && !challenge.challenge} load={mastermindService.getSettings} onGenerate={handleGenerate}
                                   resume={resumable ? {elapsedMs: resumable.elapsedMs, onResume: handleResume} : undefined}
                                   sizeLegend="Nombre de pions" sizeLabel={s => String(s)}
                                   amountLabel="Couleurs"/>
            }
        >
            {puzzle && (
                <>
                    <div className="mm-board" ref={board} style={{"--pegs": puzzle.size, "--rows": puzzle.maxAttempts} as CSSProperties}>
                        {Array.from({length: rows}, (_, row) => {
                            const guess = puzzle.guesses[row];
                            const isCurrent = row === used && playing;
                            const pegs: (number | null)[] = guess?.colors ?? (isCurrent ? draft.pegs : Array.from({length: puzzle.size}, () => null));
                            return (
                                <div key={isCurrent ? `current-${shake}` : row}
                                     className={`mm-row ${isCurrent ? "current" : ""} ${isCurrent && shake ? "shake" : ""} ${guess ? "played" : ""} ${lessonClass(coach.lit, row)}`}>
                                    <span className="mm-index">{row + 1}</span>
                                    <div className="mm-pegs">
                                        {pegs.map((color, i) => isCurrent ? (
                                            <button type="button" key={i} disabled={busy || coach.locked}
                                                    className={`mm-peg ${color === null ? "empty" : ""} ${draft.cursor === i ? "selected" : ""}`}
                                                    style={pegStyle(color)} aria-label={`Pion ${i + 1} : ${pegName(color)}`}
                                                    onClick={() => changeDraft(pickPeg(draft, i))}/>
                                        ) : (
                                            <span key={i} className={`mm-peg ${color === null ? "empty" : ""}`} style={pegStyle(color)}
                                                  title={color === null ? undefined : pegName(color)}/>
                                        ))}
                                    </div>
                                    <div className="mm-feedback" aria-label={guess ? `${guess.placed} bien placés, ${guess.misplaced} mal placés` : undefined}>
                                        {guess && (
                                            <>
                                                <span className="mm-score placed" title="Bien placés">{guess.placed}</span>
                                                <span className="mm-score misplaced" title="Mal placés">{guess.misplaced}</span>
                                            </>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {secret !== null && (
                        <div className="word-lost" role="status">
                            <p>La combinaison était</p>
                            <div className="mm-pegs mm-secret" aria-label={secret.map(pegName).join(", ")}>
                                {secret.map((color, i) => <span key={i} className="mm-peg" style={pegStyle(color)} title={pegName(color)}/>)}
                            </div>
                            <button type="button" className="modal-button" onClick={flow.newGame}>Nouvelle partie</button>
                        </div>
                    )}

                    {coach.bubble}

                    {secret === null && coach.controls && (
                        <div className={`mm-palette ${coach.locked ? "waiting" : ""}`} role="group" aria-label="Couleurs" style={{"--colors": palette.length} as CSSProperties}>
                            <div className="mm-colors">
                                {palette.map((color, index) => (
                                    <button type="button" key={color.name} className="mm-peg mm-color" disabled={!canPlay || busy}
                                            style={pegStyle(index)} aria-label={color.name} title={`${color.name} (${index + 1})`}
                                            onClick={() => changeDraft(placeColor(draft, index))}>
                                        <span>{index + 1}</span>
                                    </button>
                                ))}
                            </div>
                            <div className="mm-actions">
                                <button type="button" className="mm-action" disabled={!canPlay || busy} aria-label="Effacer"
                                        onClick={() => changeDraft(erase(draft))}>
                                    <FaBackspace aria-hidden/>
                                </button>
                                <button type="button" className="mm-action mm-submit" disabled={!canPlay || busy || !isComplete(draft)}
                                        onClick={() => void submit()}>
                                    Valider
                                </button>
                            </div>
                        </div>
                    )}
                </>
            )}
        </WordGameShell>
    );
}

import {sound, useCountdownTicks} from "../../Services/sound.ts";
import "./Quizz.scss";
import "./QuizzHub.scss";
import {type CSSProperties, useCallback, useEffect, useRef, useState} from "react";
import {Link, useSearchParams} from "react-router-dom";
import {FaBolt, FaCheck, FaRedo, FaSlidersH, FaTimes} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import {ApiError} from "../../api/api.ts";
import {type AttackEnd, type AttackQuestion, quizzService, type TopicChoice} from "../../Services/quizz.service.ts";
import {rewardFx} from "../../Services/rewardFx.ts";
import type {Answer} from "../../../backend/src/utils/quizzDuel.ts";
import {ATTACK_MS, ATTACK_PENALTY_MS, attackKey, attackTimeLeft} from "../../../backend/src/utils/quizzAttack.ts";
import {useQuizzTopics} from "./useQuizzTopics.ts";
import {readAttackBest, saveAttackBest, useAttackBest} from "./quizzRecords.ts";
import QuizzIcon from "./QuizzIcon.tsx";
import QuizzContest from "./QuizzContest.tsx";
import Loader from "../Loader/Loader.tsx";

/**
 * Partie de time attack (/quizz/solo/jouer?themes=a,b ou ?themes=all ; règles : backend/src/utils/quizzAttack.ts).
 * Le serveur tire les questions ; décompte de 3 secondes, puis les questions s'enchaînent sans pause : un clic,
 * un éclair vert ou rouge (FEEDBACK_MS, le chrono continue), la suivante. Fin quand le chrono tombe à zéro.
 * Joueur connecté : chaque réponse part au serveur dès qu'elle est donnée, la fin y est validée (record, flamme,
 * XP et crédits). Invité : record dans ce navigateur.
 * Pendant la partie, le header du site et la barre du bas sont cachés (classe quizz-playing sur le body).
 */

const COUNTDOWN_MS = 3_000;
const FEEDBACK_MS = 350;

type Played = { question: AttackQuestion; index: number };

function parseChoice(raw: string | null): TopicChoice | null {
    if (raw === "all") return "all";
    const ids = (raw ?? "").split(",").filter(id => /^[a-z0-9-]{1,60}$/.test(id));
    return ids.length > 0 ? ids : null;
}

export default function QuizzAttack() {
    const raw = useSearchParams()[0].get("themes");
    const [game, setGame] = useState(0);
    const choice = parseChoice(raw);
    if (!choice) {
        return (
            <main className="qz-page">
                <div className="qz-end"><h1>Aucun thème choisi</h1>
                    <Link to="/quizz/solo" className="qz-btn primary">Choisir des thèmes</Link></div>
            </main>
        );
    }
    return <Attack key={`${raw}-${game}`} choice={choice} onReplay={() => setGame(n => n + 1)}/>;
}

function Attack({choice, onReplay}: { choice: TopicChoice; onReplay: () => void }) {
    const auth = useAuth();
    const topics = useQuizzTopics();
    const key = attackKey(choice);
    const best = useAttackBest(choice, auth.isLoggedIn);
    const [deal, setDeal] = useState<{ id: string | null; questions: AttackQuestion[] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    // début du chrono (heure de performance.now()), fixé à l'arrivée des questions, après le décompte
    const [startAt, setStartAt] = useState<number | null>(null);
    const [now, setNow] = useState(0);
    const [ended, setEnded] = useState(false);
    const shownRef = useRef(0);
    const [round, setRound] = useState(0);
    const [played, setPlayed] = useState<Played[]>([]);
    const playedRef = useRef<Played[]>([]);
    const [flash, setFlash] = useState<{ index: number; ok: boolean } | null>(null);
    const [end, setEnd] = useState<AttackEnd | null>(null);
    const [before, setBefore] = useState(0);
    const chainRef = useRef<Promise<void>>(Promise.resolve());
    const endedRef = useRef(false);

    useEffect(() => {
        let alive = true;
        quizzService.attack(choice)
            .then(d => {
                if (!alive) return;
                setDeal({id: d.id, questions: d.questions});
                const start = performance.now() + COUNTDOWN_MS;
                shownRef.current = start;
                setStartAt(start);
            })
            .catch((err: Error) => alive && setError(err instanceof ApiError ? err.message : "Le serveur ne répond pas, réessaie dans un instant"));
        return () => {
            alive = false;
        };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Header et barre du bas cachés pendant la partie
    useEffect(() => {
        if (ended) return;
        document.body.classList.add("quizz-playing");
        return () => document.body.classList.remove("quizz-playing");
    }, [ended]);

    const wrongOf = (list: Played[]) => list.filter(p => p.index !== p.question.correct).length;
    const wrong = wrongOf(played);
    const score = played.length - wrong;

    // Fin de partie (chrono à zéro, ou plus de questions) : record, puis validation par le serveur
    const finish = useCallback(() => {
        if (endedRef.current) return;
        endedRef.current = true;
        const list = playedRef.current;
        const finalScore = list.length - wrongOf(list);
        // record de ce navigateur pour un invité, celui du serveur pour un compte (plusieurs comptes par navigateur)
        setBefore(auth.isLoggedIn ? best : Math.max(readAttackBest(key), best));
        if (!auth.isLoggedIn) saveAttackBest(key, finalScore);
        setEnded(true);
        if (!deal?.id) return;
        const id = deal.id;
        chainRef.current = chainRef.current.then(async () => {
            const result = await quizzService.attackFinish(id).catch(() => null);
            if (!result) return;
            if (result.reward) rewardFx.hold({...auth.account});
            setEnd(result);
            void auth.refresh();
            void auth.touchStreak();
        });
    }, [deal, key, auth, best]);

    // Décompte puis chrono (une image toutes les 100 ms) ; fin quand le temps est écoulé
    useEffect(() => {
        if (startAt === null || ended) return;
        const timer = window.setInterval(() => {
            const t = performance.now();
            setNow(t);
            if (t >= startAt && attackTimeLeft(t - startAt, wrongOf(playedRef.current)) <= 0) finish();
        }, 100);
        return () => window.clearInterval(timer);
    }, [startAt, ended, finish]);

    const counting = startAt === null || now < startAt;
    const left = counting ? ATTACK_MS : attackTimeLeft(now - startAt, wrong);
    useCountdownTicks(left, !counting && !ended);

    // Écran de fin : les gains filent vers le header
    const xpRef = useRef<HTMLSpanElement>(null);
    const creditsRef = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        if (!end?.reward) return;
        const reward = end.reward;
        const timer = window.setTimeout(() => rewardFx.fly(reward.xp > 0 ? xpRef.current : null, reward.credits > 0 ? creditsRef.current : null), 900);
        return () => window.clearTimeout(timer);
    }, [end]);
    useEffect(() => () => rewardFx.release(), []);

    const choose = (index: number, at: number) => {
        if (counting || ended || flash || !deal) return;
        const question = deal.questions[round]!;
        const ok = index === question.correct;
        sound.game(ok ? "correct" : "wrong");
        const answer: Answer = {index, ms: Math.max(0, Math.round(at - shownRef.current))};
        setFlash({index, ok});
        playedRef.current = [...playedRef.current, {question, index}];
        setPlayed(playedRef.current);
        const run = streakOf(playedRef.current);
        if (ok && run >= 3) window.setTimeout(() => sound.game("streak", run), 250);
        if (deal.id) {
            const id = deal.id;
            const r = round;
            chainRef.current = chainRef.current.then(() => quizzService.attackAnswer(id, r, answer).catch(() => undefined));
        }
        window.setTimeout(() => {
            setFlash(null);
            setRound(n => n + 1);
            shownRef.current = performance.now();
            if (round + 1 >= deal.questions.length) finish();
        }, FEEDBACK_MS);
    };

    if (error) {
        return (
            <main className="qz-page">
                <div className="qz-end"><h1>Impossible de lancer la partie</h1><p className="qz-sub">{error}</p>
                    <Link to="/quizz/solo" className="qz-btn primary">Changer de thèmes</Link></div>
            </main>
        );
    }
    if (!deal) return <Loader/>;

    const themeOf = (q: AttackQuestion) => topics.find(t => t.id === q.topic);

    if (ended) {
        const previous = before;
        const record = score > previous && score > 0;
        return (
            <main className="qz-page">
                <div className="qz-end">
                    <span className="qz-eyebrow">Time attack</span>
                    <h1 className={record ? "win" : ""}>{record ? "Nouveau record !" : "Temps écoulé"}</h1>
                    <p className="qz-big-score"><b>{score}</b> bonne{score > 1 ? "s" : ""} réponse{score > 1 ? "s" : ""}
                        <small>{wrong} erreur{wrong > 1 ? "s" : ""}{previous > 0 ? ` · record ${record ? "précédent " : ""}${previous}` : ""}</small></p>
                    {end?.reward ? (
                        <div className="quizz-reward" role="status">
                            {end.reward.xp > 0 && <span ref={xpRef} className="quizz-reward-chip xp">+{end.reward.xp} XP</span>}
                            {end.reward.credits > 0 && <span ref={creditsRef} className="quizz-reward-chip credits">+{end.reward.credits} crédits</span>}
                        </div>
                    ) : !auth.isLoggedIn && score > 0 && <p className="qz-sub">Connecte-toi pour gagner de l'XP et des crédits à chaque partie.</p>}
                    <div className="qz-end-actions">
                        <button type="button" className="qz-btn primary" onClick={onReplay}><FaRedo aria-hidden/> Rejouer</button>
                        <Link to="/quizz/solo" className="qz-btn ghost"><FaSlidersH aria-hidden/> Changer de thèmes</Link>
                    </div>
                    {played.length > 0 && <ol className="qz-recap">
                        {played.map((p, i) => {
                            const ok = p.index === p.question.correct;
                            const theme = themeOf(p.question);
                            return (
                                <li key={i} className={ok ? "ok" : "ko"}>
                                    {ok ? <FaCheck aria-label="Bonne réponse"/> : <FaTimes aria-label="Mauvaise réponse"/>}
                                    <span>{theme && <small>{theme.name}</small>}{p.question.question}<b>{p.question.answers[p.question.correct]}</b></span>
                                    <QuizzContest topicId={p.question.topic} question={p.question} picked={p.index}/>
                                </li>
                            );
                        })}
                    </ol>}
                </div>
            </main>
        );
    }

    if (counting) {
        const n = Math.min(COUNTDOWN_MS / 1000, Math.max(1, Math.ceil(((startAt ?? 0) - now) / 1000)));
        return (
            <main className="qz-play">
                <Link to="/quizz/solo" className="qz-quit" aria-label="Quitter la partie"><FaTimes aria-hidden/></Link>
                <div className="qz-countdown">
                    <span className="qz-eyebrow"><FaBolt aria-hidden/> Time attack · record {best}</span>
                    <b key={n}>{n}</b>
                    <p className="qz-sub">Une erreur coûte {ATTACK_PENALTY_MS / 1000} secondes.</p>
                </div>
            </main>
        );
    }

    const question = deal.questions[Math.min(round, deal.questions.length - 1)]!;
    const theme = themeOf(question);
    const seconds = Math.ceil(left / 1000);
    const streak = streakOf(played);
    return (
        <main className="qz-play" style={{"--c": theme?.color ?? "#fbbf24"} as CSSProperties}>
            <Link to="/quizz/solo" className="qz-quit" aria-label="Quitter la partie"><FaTimes aria-hidden/></Link>
            <div className="qz-play-inner">
                <div className="qz-attack-head">
                    <span className={`qz-clock ${seconds <= 10 ? "hurry" : ""}`}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
                    <span className="qz-attack-score"><b>{score}</b><small>record {best}</small></span>
                </div>
                <div className="qz-progress" aria-hidden><i style={{width: `${(left / ATTACK_MS) * 100}%`}}/></div>
                {flash && !flash.ok && <span className="qz-penalty" key={played.length}>−{ATTACK_PENALTY_MS / 1000} s</span>}
                <div className="qz-question" key={round}>
                    {theme && <span className="qz-theme"><span className="qz-theme-icon"><QuizzIcon icon={theme.icon}/></span>{theme.name}</span>}
                    <h2>{question.question}</h2>
                    <div className="qz-answers">
                        {question.answers.map((text, i) => {
                            const state = !flash ? "" : i === question.correct ? "correct" : flash.index === i ? "wrong" : "";
                            return (
                                <button key={i} type="button" data-sound="off" className={`qz-answer ${state}`} disabled={!!flash}
                                        onClick={e => choose(i, e.timeStamp)}>{text}</button>
                            );
                        })}
                    </div>
                </div>
                <p className="qz-streak">{streak >= 3 ? `🔥 ${streak} de suite` : ""}</p>
            </div>
        </main>
    );
}

// Bonnes réponses d'affilée en fin de liste
function streakOf(played: Played[]): number {
    let n = 0;
    for (let i = played.length - 1; i >= 0 && played[i]!.index === played[i]!.question.correct; i--) n++;
    return n;
}

import "./QuizzHub.scss";
import {type FormEvent, useEffect, useState} from "react";
import {Link, useNavigate, useSearchParams} from "react-router-dom";
import {FaArrowLeft, FaPlus} from "react-icons/fa";
import {useAuth} from "../../Context/authContext.ts";
import {type RoomInvite, type RoomSummary, quizzService} from "../../Services/quizz.service.ts";
import Avatar from "../Avatar/Avatar.tsx";

/**
 * Multi du Quizz (/quizz/multi) : créer un salon (j'en deviens l'admin), entrer le code d'un salon, ou accepter une
 * invitation d'un·e ami·e. Les salons où je suis déjà sont listés pour y revenir.
 * ?themes=a,b (fiche d'un thème, « Jouer en multi ») : le salon créé part avec ces thèmes.
 * Joueurs connectés seulement.
 */
export default function QuizzMulti() {
    const navigate = useNavigate();
    const {isLoggedIn} = useAuth();
    const themes = useSearchParams()[0].get("themes")?.split(",").filter(Boolean) ?? [];
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [mine, setMine] = useState<{ rooms: RoomSummary[]; invites: RoomInvite[] } | null>(null);

    useEffect(() => {
        if (!isLoggedIn) return;
        const controller = new AbortController();
        quizzService.myRooms(controller.signal).then(setMine).catch(() => undefined);
        return () => controller.abort();
    }, [isLoggedIn]);

    if (!isLoggedIn) {
        return (
            <main className="qz-page">
                <Link to="/quizz" className="qz-back"><FaArrowLeft aria-hidden/> Quizz</Link>
                <div className="qz-narrow">
                    <h1>Multi</h1>
                    <p className="qz-sub"><Link to="/login">Connecte-toi</Link> pour créer un salon et jouer avec tes ami·e·s.</p>
                </div>
            </main>
        );
    }

    const create = async () => {
        setBusy(true);
        setError(null);
        try {
            navigate(`/quizz/salon/${await quizzService.createRoom(themes)}`);
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
        }
    };

    const join = (e: FormEvent) => {
        e.preventDefault();
        const clean = code.trim().toUpperCase();
        if (clean.length === 5) navigate(`/quizz/salon/${clean}`);
        else setError("Un code de salon a 5 caractères");
    };

    return (
        <main className="qz-page">
            <Link to="/quizz" className="qz-back"><FaArrowLeft aria-hidden/> Quizz</Link>
            <div className="qz-narrow">
                <h1>Multi</h1>
                <p className="qz-sub">Joue avec tes ami·e·s, sans limite de joueurs : les mêmes questions pour tout le monde, en même temps.</p>

                <button type="button" className="qz-btn primary wide" disabled={busy} onClick={() => void create()}>
                    <FaPlus aria-hidden/> Créer un salon{themes.length > 0 ? ` (${themes.length} thème${themes.length > 1 ? "s" : ""})` : ""}
                </button>
                <form className="qz-join" onSubmit={join}>
                    <input value={code} onChange={e => setCode(e.target.value.toUpperCase().slice(0, 5))} placeholder="CODE"
                           aria-label="Code du salon" autoCapitalize="characters" autoComplete="off" spellCheck={false}/>
                    <button type="submit" className="qz-btn ghost" disabled={code.trim().length === 0}>Rejoindre</button>
                </form>
                {error && <p className="qz-error" role="alert">{error}</p>}

                {mine && mine.rooms.length > 0 && (
                    <section className="qz-card">
                        <h2>Tes salons</h2>
                        <ul className="qz-list">
                            {mine.rooms.map(r => (
                                <li key={r.code}>
                                    <span className="qz-list-main"><strong>Salon {r.code}</strong>
                                        <small>{r.adminName} · {r.members} joueur{r.members > 1 ? "s" : ""}{r.playing ? " · partie en cours" : ""}</small></span>
                                    <Link to={`/quizz/salon/${r.code}`} className="qz-btn primary small">Revenir</Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                <section className="qz-card">
                    <h2>Invitations</h2>
                    {!mine ? <p className="qz-sub">Chargement…</p> : mine.invites.length === 0 ? (
                        <p className="qz-sub">Aucune invitation pour l'instant. Tes ami·e·s peuvent t'inviter depuis leur salon.</p>
                    ) : (
                        <ul className="qz-list">
                            {mine.invites.map(i => (
                                <li key={i.code}>
                                    <Avatar seed={i.from.avatar} fallback={i.from.name} size={2.2} level={i.from.level}/>
                                    <span className="qz-list-main"><strong>{i.from.name} t'invite</strong>
                                        <small>Salon {i.code} · {i.members} joueur{i.members > 1 ? "s" : ""}{i.playing ? " · partie en cours" : ""}</small></span>
                                    <Link to={`/quizz/salon/${i.code}`} className="qz-btn primary small">Entrer</Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </main>
    );
}

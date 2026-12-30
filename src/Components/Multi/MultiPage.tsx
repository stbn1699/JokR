import "./Multi.scss";
import "./MultiHub.scss";
import {type FormEvent, useState} from "react";
import {FaArrowRight, FaBook, FaChevronRight, FaPlus} from "react-icons/fa";
import RecapEntry from "../Recap/RecapEntry.tsx";
import {useNavigate} from "react-router-dom";
import {useAuth} from "../../Context/authContext.ts";
import {multiService, type RoomGameCode} from "../../Services/multi.service.ts";
import IdentityForm from "./IdentityForm.tsx";
import {MULTI_GAMES} from "./multiGames.ts";
import RulesDialog from "./rules/RulesDialog.tsx";

/**
 * Onglet « Multijoueur » (/multijoueur) : l'accueil du multijoueur, dans le site (avec son header), à ne pas confondre
 * avec le salon lui-même (écran plein écran à part, voir RoomPage). Deux grandes actions, « Créer un salon » et
 * « Rejoindre » avec un code, comment ça marche en trois étapes, puis les jeux (cartes sur ordinateur, liste sur téléphone).
 * « Créer un salon », ou un clic sur un jeu, crée un salon (ce jeu présélectionné) dont on devient le chef : on y attend
 * les autres, le chef choisit le jeu et lance la partie. Un invité donne d'abord son pseudo.
 * Un code reçu d'un·e ami·e mène à son salon (/multijoueur/<code>, le même lien que celui qu'on partage).
 * Un jeu prévu mais pas encore jouable peut avoir sa carte « bientôt » (voir multiGames.ts).
 */

const CODE_LENGTH = 5;
// jeu présélectionné par « Créer un salon »
const DEFAULT_GAME: RoomGameCode = "morpion";

export default function MultiPage() {
    const navigate = useNavigate();
    const {isLoggedIn} = useAuth();
    const [code, setCode] = useState("");
    // jeu choisi par un invité, en attente de son pseudo
    const [asking, setAsking] = useState<RoomGameCode | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    // règles ouvertes (jeu)
    const [rules, setRules] = useState<RoomGameCode | null>(null);

    const create = async (game: RoomGameCode, name?: string) => {
        const room = await multiService.create(game, name);
        navigate(`/multijoueur/${room}`);
    };

    const pick = (game: RoomGameCode) => {
        if (!isLoggedIn) return setAsking(game);
        if (busy) return;
        setBusy(true);
        setError(null);
        create(game).catch(err => {
            setError(err instanceof Error ? err.message : "Une erreur est survenue.");
            setBusy(false);
        });
    };

    const join = (e: FormEvent) => {
        e.preventDefault();
        const clean = code.trim().toUpperCase();
        if (clean.length === CODE_LENGTH) navigate(`/multijoueur/${clean}`);
    };

    return (
        <main className="multi-hub">
            <header className="multi-hub-head">
                <h1>Multijoueur</h1>
                <p>Joue en direct avec tes ami·e·s. Pas besoin de compte.</p>
            </header>

            <RecapEntry/>

            <div className="multi-hub-actions">
                <button type="button" className="multi-hub-create" disabled={busy} onClick={() => pick(DEFAULT_GAME)}>
                    <span className="multi-hub-plus" aria-hidden><FaPlus/></span>
                    <span>
                        <strong>Créer un salon</strong>
                        <small>Tu choisis le jeu, tes ami·e·s te rejoignent</small>
                    </span>
                </button>
                <form className="multi-hub-join" onSubmit={join}>
                    <label htmlFor="multi-code">
                        <strong>Rejoindre un salon</strong>
                        <small>Entre le code qu'on t'a envoyé</small>
                    </label>
                    <div>
                        <input id="multi-code" value={code} maxLength={CODE_LENGTH} placeholder="ABCDE" autoComplete="off"
                               autoCapitalize="characters" spellCheck={false} enterKeyHint="go"
                               onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/>
                        <button type="submit" disabled={code.length !== CODE_LENGTH} aria-label="Rejoindre">
                            <FaArrowRight aria-hidden/>
                        </button>
                    </div>
                </form>
            </div>

            {error && <p className="multi-error" role="alert">{error}</p>}

            <ol className="multi-hub-steps">
                <li><b>1</b> Crée un salon</li>
                <li><b>2</b> Envoie le lien ou le code</li>
                <li><b>3</b> Choisis le jeu et lance</li>
            </ol>

            <h2 className="multi-hub-title">Les jeux</h2>
            <div className="multi-hub-games">
                {MULTI_GAMES.map(g => {
                    const gameCode = g.code;
                    return (
                        <div key={g.name} className="multi-hub-game-wrap">
                            <button type="button" className={`multi-hub-game ${gameCode ? "" : "soon"}`}
                                    disabled={!gameCode || busy} onClick={() => gameCode && pick(gameCode)}
                                    title={gameCode ? `Créer un salon de ${g.name}` : undefined}>
                                <img src={g.icon} alt="" draggable={false} onError={e => e.currentTarget.style.visibility = "hidden"}/>
                                <span>
                                    <strong>{g.name}</strong>
                                    <small>{g.text}</small>
                                    <em>{gameCode ? g.players : "bientôt"}</em>
                                </span>
                                {gameCode && <FaChevronRight className="multi-hub-chevron" aria-hidden/>}
                            </button>
                            {gameCode && (
                                <button type="button" className="multi-hub-rules" onClick={() => setRules(gameCode)}
                                        aria-label={`Règles : ${g.name}`} title={`Règles : ${g.name}`}>
                                    <FaBook aria-hidden/> <span>Règles</span>
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>

            {rules && <RulesDialog game={rules} onClose={() => setRules(null)}/>}
            {asking && (
                <div className="multi-modal" role="dialog" aria-modal onClick={e => e.target === e.currentTarget && setAsking(null)}>
                    <IdentityForm title="Nouveau salon" submitLabel="Créer le salon" onCancel={() => setAsking(null)}
                                  onSubmit={name => create(asking, name)}/>
                </div>
            )}
        </main>
    );
}

import "../Hasard/Hasard.scss";
import "./Multi.scss";
import {type FormEvent, useState} from "react";
import RecapEntry from "../Recap/RecapEntry.tsx";
import {useNavigate} from "react-router-dom";
import {useAuth} from "../../Context/authContext.ts";
import {multiService, type RoomGameCode} from "../../Services/multi.service.ts";
import GameCard from "../Hasard/GameCard.tsx";
import IdentityForm from "./IdentityForm.tsx";
import {MULTI_GAMES} from "./multiGames.ts";

/**
 * Onglet « Multijoueur » (/multijoueur) : jeux à plusieurs dans un salon à code.
 * « Créer un salon », ou un clic sur un jeu, crée un salon (ce jeu présélectionné) dont on devient le chef : on y attend
 * les autres, le chef choisit le jeu et lance la partie. Un invité donne d'abord son pseudo.
 * Un code reçu d'un·e ami·e mène à son salon (/multijoueur/<code>, le même lien que celui qu'on partage).
 * Cartes « bientôt » : les jeux prévus (Yams, jeux de cartes).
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
        <main className="hasard multi">
            <header className="multi-intro">
                <h1>Multijoueur</h1>
                <p>Crée un salon, envoie le lien ou le code à tes ami·e·s, et jouez ensemble. Pas besoin de compte pour jouer.</p>
            </header>

            <RecapEntry/>

            <div className="multi-start">
                <button type="button" className="multi-btn primary big" disabled={busy} onClick={() => pick(DEFAULT_GAME)}>
                    Créer un salon
                </button>
                <span className="multi-or">ou</span>
                <form className="multi-join" onSubmit={join}>
                    <label htmlFor="multi-code">Tu as un code ?</label>
                    <input id="multi-code" value={code} maxLength={CODE_LENGTH} placeholder="ABCDE" autoComplete="off"
                           onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/>
                    <button type="submit" className="multi-btn primary" disabled={code.length !== CODE_LENGTH}>Rejoindre</button>
                </form>
            </div>

            {error && <p className="multi-error" role="alert">{error}</p>}

            <h2 className="multi-subtitle">Les jeux</h2>
            <div className="hasard-games">
                {MULTI_GAMES.map(g => {
                    const gameCode = g.code;
                    return (
                        <GameCard key={g.name} icon={g.icon} name={g.name} text={g.text}
                                  onClick={gameCode ? () => pick(gameCode) : undefined}
                                  tags={[gameCode ? {text: g.players, kind: "live"} : {text: "bientôt", kind: "gain"}]}/>
                    );
                })}
            </div>

            {asking && (
                <div className="multi-modal" role="dialog" aria-modal onClick={e => e.target === e.currentTarget && setAsking(null)}>
                    <IdentityForm title="Nouveau salon" submitLabel="Créer le salon" onCancel={() => setAsking(null)}
                                  onSubmit={name => create(asking, name)}/>
                </div>
            )}
        </main>
    );
}

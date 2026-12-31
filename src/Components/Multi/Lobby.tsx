import {useState} from "react";
import {Link} from "react-router-dom";
import {FaBook, FaCrown, FaExchangeAlt, FaPlay, FaPlus, FaRobot, FaSlidersH, FaTimes} from "react-icons/fa";
import {BOT_LEVELS, botLevelName} from "../../../backend/src/utils/bots/levels.ts";
import {multiService, type RoomGameCode, type RoomMember, type RoomView} from "../../Services/multi.service.ts";
import {useNarrowScreen} from "../../Services/useSmallScreen.ts";
import Avatar from "../Avatar/Avatar.tsx";
import Sheet from "../Sheet/Sheet.tsx";
import {MULTI_GAMES} from "./multiGames.ts";
import {InviteCard} from "./SalonInvite.tsx";
import {RoomSettingsSheet, RoomSettingsSummary} from "./RoomSettings.tsx";
import {stakeOf} from "../../../backend/src/utils/gameSettings.ts";
import {POKER_ACCOUNT_DAYS} from "../../../backend/src/utils/pokerTable.ts";
import {useAuth} from "../../Context/authContext.ts";
import "./PokerTable.scss";
import RulesDialog from "./rules/RulesDialog.tsx";

/**
 * Salon d'attente (dans la page plein écran du salon, voir RoomPage) :
 * - le jeu choisi, en grand. Le chef le change : sur ordinateur dans la liste juste dessous, sur téléphone dans une
 *   feuille qui monte du bas (« Changer de jeu ») ;
 * - les places du jeu : joueurs, puis places libres (le chef y ajoute un robot, du niveau Débutant à Expert) ;
 * - les spectateurs (plus de monde que de places) : le chef en fait jouer un en choisissant ensuite le joueur qui lui
 *   laisse sa place ;
 * - l'invitation (code et lien) et le bouton « Lancer la partie » (fixé en bas de l'écran sur téléphone) ;
 * - « Réglages » (RoomSettings) : variante et règles du jeu, choisies par le chef ; tout le monde voit ce qui change ;
 * - mise en crédits (cave du poker, mise des autres jeux) : le chef la choisit dans les réglages, chacun l'accepte ici ; seuls ceux-là jouent, sans
 *   robots ni invités ;
 * - « Règles » ouvre les règles complètes du jeu choisi (rules/RulesDialog).
 */

// niveau proposé par défaut pour un nouveau robot (Moyen)
const DEFAULT_BOT_LEVEL = 3;

export default function Lobby({room}: { room: RoomView }) {
    const narrow = useNarrowScreen();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // spectateur choisi par le chef, en attente du joueur à remplacer
    const [incoming, setIncoming] = useState<string | null>(null);
    // place libre où le chef choisit le niveau d'un robot
    const [botSlot, setBotSlot] = useState<number | null>(null);
    const [picking, setPicking] = useState(false);
    const [rules, setRules] = useState(false);
    const [settings, setSettings] = useState(false);
    const isHost = room.you === room.hostId;
    const host = room.members.find(m => m.id === room.hostId);
    const players = room.seats.map(id => room.members.find(m => m.id === id)).filter((m): m is RoomMember => !!m);
    const spectators = room.members.filter(m => !room.seats.includes(m.id));
    const missing = Math.max(0, room.minPlayers - room.members.length);
    const free = Math.max(0, room.capacity - players.length);
    // places libres montrées : une par joueur qui manque pour lancer, sinon une seule carte pour toutes les autres
    const freeSlots = players.length < room.minPlayers ? room.minPlayers - players.length : Math.min(free, 1);
    const grouped = players.length >= room.minPlayers && free > 1;
    // spectateur parti entre-temps : plus d'échange en cours
    const pending = incoming && spectators.some(m => m.id === incoming) ? incoming : null;
    const game = MULTI_GAMES.find(g => g.code === room.game) ?? MULTI_GAMES[0];

    // crédits à mettre par joueur : cave du poker ou mise des autres jeux (null : rien en jeu)
    const {isLoggedIn, account, adminMode} = useAuth();
    const poker = room.game === "poker";
    const cave = stakeOf(room.game, room.settings);
    const word = poker ? "cave" : "mise";
    const robots = players.some(m => m.bot !== null);
    const staked = players.filter(m => m.staked).length;
    const iAmSeated = players.some(m => m.id === room.you);
    const iStaked = players.some(m => m.id === room.you && m.staked);
    const waitingStakes = cave !== null && staked < room.minPlayers;

    const act = (action: Promise<void>) => {
        setBusy(true);
        setError(null);
        action.catch(err => setError(err instanceof Error ? err.message : "Une erreur est survenue."))
            .finally(() => setBusy(false));
    };

    const choose = (code: RoomGameCode) => {
        setPicking(false);
        if (code !== room.game) act(multiService.choose(room.code, code));
    };

    const addBot = (level: number) => {
        setBotSlot(null);
        act(multiService.addBot(room.code, level));
    };

    const swapWith = (player: string) => {
        if (!pending) return;
        setIncoming(null);
        act(multiService.swap(room.code, player, pending));
    };

    const role = (m: RoomMember) => m.bot ? <span className="salon-bot-level">Robot · {botLevelName(m.bot)}</span>
        : m.id === room.hostId ? "Chef du salon" : m.account ? "Joueur" : "Invité";

    const picker = (
        <div className="salon-picker" role="radiogroup" aria-label="Jeux">
            {MULTI_GAMES.map(g => {
                const selected = g.code === room.game;
                const gameCode = g.code;
                return (
                    <button key={g.name} type="button" role="radio" aria-checked={selected}
                            className={`salon-pick ${selected ? "selected" : ""} ${gameCode ? "" : "soon"}`}
                            disabled={!gameCode || !isHost || busy}
                            onClick={() => gameCode && choose(gameCode)}>
                        <img src={g.icon} alt="" draggable={false} onError={e => e.currentTarget.style.visibility = "hidden"}/>
                        <strong>{g.name}</strong>
                        <small>{gameCode ? g.players : "bientôt"}</small>
                    </button>
                );
            })}
        </div>
    );

    // la somme se choisit dans les réglages ; ici, chacun l'accepte
    const stake = cave !== null && iAmSeated && (
        <div className="salon-stake">
            {!isLoggedIn ? <p>Il faut un compte pour jouer des crédits. <Link to="/login">Connecte-toi</Link></p>
                : adminMode ? <p>Quitte le mode admin pour jouer des crédits</p>
                    : iStaked ? (
                        <>
                            <p>Tu as accepté la {word} de <strong>{cave} crédits</strong></p>
                            <button type="button" className="salon-btn small" disabled={busy} onClick={() => act(multiService.stake(room.code, null))}>Changer d'avis</button>
                        </>
                    ) : (
                        <>
                            <button type="button" className="salon-btn primary" disabled={busy || account.credits < cave}
                                    onClick={() => act(multiService.stake(room.code, cave))}>Jouer avec {cave} crédits</button>
                            <small>{account.credits < cave ? `Tu as ${account.credits.toLocaleString("fr-FR")} crédits, il en faut ${cave}`
                                : `${poker ? "Retirés au lancement. Tu repars avec les jetons qu'il te reste, et tu ne peux pas perdre plus." : "Retirés au lancement. Le gagnant prend tout, les ex æquo partagent. Partir en pleine partie, c'est perdre sa mise."} Compte d'au moins ${POKER_ACCOUNT_DAYS} jours.`}</small>
                        </>
                    )}
        </div>
    );

    const launch = (
        <div className="salon-launch">
            {isHost ? (
                <>
                    <button type="button" className="salon-go" disabled={busy || missing > 0 || waitingStakes || (cave !== null && robots)}
                            onClick={() => act(multiService.start(room.code))}>
                        <FaPlay aria-hidden/> Lancer la partie
                    </button>
                    <p>{missing > 0 ? `Encore ${missing} joueur${missing > 1 ? "s" : ""} pour lancer`
                        : cave !== null && robots ? "Pas de robots quand on joue des crédits : retire-les"
                        : waitingStakes ? `Il faut au moins ${room.minPlayers} joueurs qui acceptent la ${word}`
                            : cave !== null && staked < players.length ? `${staked} joueurs sur ${players.length} ont accepté la ${word}, les autres regarderont`
                                : "Tout le monde est prêt ?"}</p>
                </>
            ) : (
                <p className="salon-waiting">
                    <span className="salon-dots" aria-hidden><i/><i/><i/></span>
                    {host?.name ?? "Le chef"} va lancer la partie
                </p>
            )}
            {error && <p className="multi-error" role="alert">{error}</p>}
        </div>
    );

    return (
        <div className="salon-lobby">
            <section className="salon-stage" aria-label="Jeu">
                <div className="salon-hero">
                    <img src={game.icon} alt="" draggable={false}/>
                    <div>
                        <small>{isHost ? "Tu as choisi" : "Jeu choisi"}</small>
                        <h1>{game.name}</h1>
                        <p>{game.text}</p>
                        <span className="salon-chip">{game.players}</span>
                        <RoomSettingsSummary room={room}/>
                    </div>
                    <div className="salon-hero-actions">
                        <button type="button" className="salon-btn primary" onClick={() => setSettings(true)}>
                            <FaSlidersH aria-hidden/> Réglages
                        </button>
                        <button type="button" className="salon-btn" onClick={() => setRules(true)}>
                            <FaBook aria-hidden/> Règles
                        </button>
                        {isHost && narrow && (
                            <button type="button" className="salon-btn" disabled={busy} onClick={() => setPicking(true)}>
                                <FaExchangeAlt aria-hidden/> Autre jeu
                            </button>
                        )}
                    </div>
                </div>
                {!narrow && (
                    <>
                        <h2 className="salon-title">{isHost ? "Choisis le jeu" : "Les jeux"}</h2>
                        {picker}
                    </>
                )}
            </section>

            <section className="salon-side" aria-label="Joueurs">
                <h2 className="salon-title">
                    Joueurs <span className={room.members.length > room.capacity ? "over" : ""}>{players.length} / {room.capacity}</span>
                </h2>
                <ul className="salon-seats">
                    {players.map((m, i) => (
                        <li key={m.id} className={`salon-seat seat-${i} ${m.id === room.you ? "me" : ""} ${m.online ? "" : "away"}`}>
                            <Avatar seed={m.avatar} fallback={m.name} size={2.6}/>
                            <span className="salon-seat-name">
                                <strong>{m.account ? <Link to={`/joueur/${encodeURIComponent(m.name)}`}>{m.name}</Link> : m.name}</strong>
                                <small>{m.id === room.you ? "Toi" : role(m)}{cave !== null && m.staked && <em> · {word} acceptée</em>}{!m.online && <em> · hors ligne</em>}</small>
                            </span>
                            {m.id === room.hostId && <FaCrown className="salon-crown" title="Chef du salon"/>}
                            {isHost && pending && (
                                <button type="button" className="salon-btn small" disabled={busy} title="Ce joueur laisse sa place et devient spectateur"
                                        onClick={() => swapWith(m.id)}><FaExchangeAlt aria-hidden/> Échanger</button>
                            )}
                            {isHost && m.bot !== null && !pending && (
                                <button type="button" className="salon-icon-btn" title={`Retirer ${m.name}`} aria-label={`Retirer ${m.name}`}
                                        disabled={busy} onClick={() => act(multiService.removeBot(room.code, m.id))}>
                                    <FaTimes aria-hidden/>
                                </button>
                            )}
                        </li>
                    ))}
                    {Array.from({length: freeSlots}, (_, i) => (
                        <li key={`free-${i}`} className={`salon-seat free ${botSlot === i ? "open" : ""}`}>
                            {botSlot === i ? (
                                <div className="salon-bot-pick">
                                    <span><FaRobot aria-hidden/> Niveau du robot</span>
                                    <div>
                                        {BOT_LEVELS.map((name, level) => (
                                            <button key={name} type="button" className={`salon-btn small ${level + 1 === DEFAULT_BOT_LEVEL ? "primary" : ""}`}
                                                    disabled={busy} onClick={() => addBot(level + 1)}>{name}</button>
                                        ))}
                                    </div>
                                    <button type="button" className="salon-icon-btn" aria-label="Annuler" onClick={() => setBotSlot(null)}>
                                        <FaTimes aria-hidden/>
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <span className="salon-free-dot" aria-hidden><FaPlus/></span>
                                    <span className="salon-seat-name">
                                        <strong>{grouped ? `${free} places libres` : "Place libre"}</strong>
                                        <small>{grouped ? "À inviter" : "En attente d'un joueur"}</small>
                                    </span>
                                    {isHost && cave === null && (
                                        <button type="button" className="salon-btn small" disabled={busy} onClick={() => setBotSlot(i)}>
                                            <FaRobot aria-hidden/> Robot
                                        </button>
                                    )}
                                </>
                            )}
                        </li>
                    ))}
                </ul>

                {spectators.length > 0 && (
                    <div className="salon-watchers">
                        <h3>Spectateurs <span>{spectators.length}</span></h3>
                        <ul>
                            {spectators.map(m => (
                                <li key={m.id} className={pending === m.id ? "picked" : ""}>
                                    <Avatar seed={m.avatar} fallback={m.name} size={1.8}/>
                                    <span>{m.name}{m.id === room.you && " (toi)"}</span>
                                    {m.id === room.hostId && <FaCrown className="salon-crown" title="Chef du salon"/>}
                                    {isHost && (
                                        <button type="button" className={`salon-btn small ${pending === m.id ? "primary" : ""}`} disabled={busy}
                                                title={pending === m.id ? "Annuler l'échange" : "Choisis ensuite le joueur qui lui laisse sa place"}
                                                onClick={() => setIncoming(pending === m.id ? null : m.id)}>
                                            {pending === m.id ? "Annuler" : "Faire jouer"}
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                        <p className="salon-hint">{pending ? "Choisis le joueur qui laisse sa place." : "Les spectateurs regardent la partie."}</p>
                    </div>
                )}

                {stake}
                <InviteCard code={room.code}/>
                {launch}
            </section>

            {rules && <RulesDialog game={room.game} settings={room.settings} onClose={() => setRules(false)}/>}
            {settings && <RoomSettingsSheet key={room.game} room={room} onClose={() => setSettings(false)}/>}
            {picking && (
                <Sheet label="Choisir le jeu" title="Choisis le jeu" onClose={() => setPicking(false)}>
                    {picker}
                </Sheet>
            )}
        </div>
    );
}

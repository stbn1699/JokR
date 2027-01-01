import type {ReactNode} from "react";
import {BOT_LEVELS} from "../../../../backend/src/utils/bots/levels.ts";
import {changedSettings, settingDefs} from "../../../../backend/src/utils/gameSettings.ts";
import {YAMS_BONUS, YAMS_BONUS_AT, YAMS_ROLLS} from "../../../../backend/src/utils/yams.ts";
import {POKER_ACCOUNT_DAYS, POKER_MAX_DISCARDS, POKER_MAX_PLAYERS, POKER_MIN_PLAYERS, POKER_TURN_MS} from "../../../../backend/src/utils/pokerTable.ts";
import {DEFAULT_FORMATIONS, FORMATIONS} from "../../../../backend/src/utils/foot.ts";
import {CHROMO_HAND, CHROMO_MAX_PLAYERS, CHROMO_MIN_PLAYERS} from "../../../../backend/src/utils/chromo.ts";
import {chromoCardName, chromoCardUrl, DEFAULT_CHROMO_SKIN} from "../../../Services/chromoSkins.ts";
import type {RoomGameCode} from "../../../Services/multi.service.ts";

/**
 * Règles complètes des jeux du multijoueur, affichées dans la fenêtre des règles (RulesDialog).
 * Elles décrivent ce que fait vraiment le jeu (backend/src/utils/<jeu>.ts) : si une règle change dans le code, la
 * changer ici aussi. Les variantes et réglages viennent de gameSettings.ts : ceux du salon en premier, tous à la fin. Chaque jeu est une suite de <Part> (titre = entrée du sommaire de la fenêtre), et finit par les
 * règles communes du salon.
 */

export function Part({title, children}: { title: string; children: ReactNode }) {
    return (
        <section className="mrules-part" data-title={title}>
            <h3>{title}</h3>
            {children}
        </section>
    );
}

// Dés d'exemple (Yams)
function Dice({values, kept = []}: { values: number[]; kept?: number[] }) {
    return (
        <span className="mrules-dice" aria-label={`Dés : ${values.join(", ")}`}>
            {values.map((v, i) => <span key={i} className={kept.includes(i) ? "kept" : ""}>{v}</span>)}
        </span>
    );
}

// Petite grille de morpion d'exemple : "x", "o" ou " " par case ; `hot` : cases à faire ressortir
function MiniGrid({cells, hot = []}: { cells: string; hot?: number[] }) {
    return (
        <span className="mrules-grid" aria-hidden>
            {[...cells].map((c, i) => <span key={i} className={`${c === "x" ? "x" : c === "o" ? "o" : ""} ${hot.includes(i) ? "hot" : ""}`}>
                {c === "x" ? "✕" : c === "o" ? "◯" : ""}
            </span>)}
        </span>
    );
}

function Tip({children}: { children: ReactNode }) {
    return <p className="mrules-tip"><strong>Astuce</strong> {children}</p>;
}

// Ce qui change dans ce salon, avant les règles classiques
function SalonSettings({game, settings}: { game: RoomGameCode; settings: Record<string, string> }) {
    const changes = changedSettings(game, settings);
    if (changes.length === 0) return null;
    return (
        <Part title="Dans ce salon">
            <p>Ces réglages passent avant les règles classiques décrites plus bas :</p>
            <ul>{changes.map(c => <li key={c.key}><strong>{c.label} : {c.value}</strong>{c.hint && `. ${c.hint}.`}</li>)}</ul>
        </Part>
    );
}

// Tous les choix qui changent quelque chose, avec leur explication
function AllSettings({game}: { game: RoomGameCode }) {
    return (
        <Part title="Variantes et réglages">
            <p>Le chef les choisit au salon d'attente, avec le bouton « Réglages ». Par défaut, ce sont les règles classiques.</p>
            <table className="mrules-table">
                <tbody>
                {settingDefs(game).filter(def => def.key !== "bet").map(def => (
                    <tr key={def.key}>
                        <td>{def.label}</td>
                        <td>{def.options.map(o => <div key={o.value}><strong>{o.label}</strong>{o.hint && ` : ${o.hint}`}</div>)}</td>
                    </tr>
                ))}
                </tbody>
            </table>
        </Part>
    );
}

export default function GameRules({game, settings}: { game: RoomGameCode; settings?: Record<string, string> }) {
    return (
        <>
            {settings && <SalonSettings game={game} settings={settings}/>}
            {game === "morpion" && <MorpionRules/>}
            {game === "ultime" && <UltimeRules/>}
            {game === "quatre" && <QuatreRules/>}
            {game === "yams" && <YamsRules/>}
            {game === "chromo" && <ChromoRules/>}
            {game === "billard" && <BillardRules/>}
            {game === "foot" && <FootRules/>}
            {game === "poker" && <PokerRules/>}
            <AllSettings game={game}/>
            <RoomRules duel={game !== "yams" && game !== "chromo" && game !== "poker"} table={game === "poker"}/>
            {game !== "poker" && <BetRules/>}
        </>
    );
}

// Cartes de Chromo d'exemple (images du skin classique)
function Cards({ids}: { ids: number[] }) {
    return (
        <span className="mrules-cards">
            {ids.map(id => <img key={id} src={chromoCardUrl(DEFAULT_CHROMO_SKIN, id)} alt={chromoCardName(id)}/>)}
        </span>
    );
}

function ChromoRules() {
    // cartes : couleur c (0 violet, 1 orange, 2 turquoise, 3 rose) → c × 25 + k (voir backend/src/utils/chromo.ts)
    const num = (c: number, v: number) => c * 25 + v;
    return (
        <>
            <Part title="En bref">
                <p>Chacun reçoit {CHROMO_HAND} cartes. À ton tour, pose une carte qui suit la <strong>couleur</strong> ou le <strong>chiffre</strong> de la
                    carte du dessus. Le premier qui n'a plus de carte gagne.</p>
                <ul className="mrules-facts">
                    <li><b>{CHROMO_MIN_PLAYERS} à {CHROMO_MAX_PLAYERS}</b> joueurs</li>
                    <li><b>108</b> cartes</li>
                    <li><b>5 à 15</b> minutes</li>
                </ul>
            </Part>
            <Part title="Les cartes">
                <p>Quatre couleurs, chacune avec sa forme dans le coin : violet ●, orange ▲, turquoise ■, rose ◆.</p>
                <table className="mrules-table">
                    <thead>
                    <tr><th>Carte</th><th>Effet</th><th>Nombre</th></tr>
                    </thead>
                    <tbody>
                    <tr><td><Cards ids={[num(2, 7)]}/> Chiffres 0 à 9</td><td>aucun</td><td>par couleur : un 0, deux de chaque chiffre de 1 à 9</td></tr>
                    <tr><td><Cards ids={[num(1, 19)]}/> +2</td><td>le joueur suivant pioche 2 cartes et passe son tour</td><td>2 par couleur</td></tr>
                    <tr><td><Cards ids={[num(3, 21)]}/> Demi-tour</td><td>le jeu change de sens</td><td>2 par couleur</td></tr>
                    <tr><td><Cards ids={[num(0, 23)]}/> Saute</td><td>le joueur suivant passe son tour</td><td>2 par couleur</td></tr>
                    <tr><td><Cards ids={[100]}/> Caméléon</td><td>se pose sur tout ; tu choisis la couleur qui suit</td><td>4</td></tr>
                    <tr><td><Cards ids={[104]}/> Caméléon +4</td><td>comme le Caméléon, et le suivant pioche 4 cartes et passe son tour</td><td>4</td></tr>
                    </tbody>
                </table>
            </Part>
            <Part title="Un tour">
                <ul>
                    <li>Pose une carte de la <strong>couleur en cours</strong>, ou du <strong>même chiffre ou symbole</strong> que la carte du dessus, ou un
                        Caméléon. Exemple : sur <Cards ids={[num(0, 5)]}/> tu peux poser <Cards ids={[num(0, 2), num(2, 5)]}/>.</li>
                    <li>Le Caméléon +4 se pose à tout moment, même si tu as la couleur.</li>
                    <li>Tu ne peux pas, ou tu ne veux pas ? <strong>Pioche une carte</strong>. Si elle se pose, tu peux la poser tout de suite ou la garder ;
                        sinon, ton tour passe. On ne pioche qu'une fois par tour.</li>
                </ul>
            </Part>
            <Part title="Cumul des +2 et +4">
                <ul>
                    <li>Sous un +2, tu peux <strong>renvoyer</strong> un +2 ou un Caméléon +4 au lieu de piocher : la note s'additionne et passe au suivant.</li>
                    <li>Sous un Caméléon +4, seul un autre Caméléon +4 se renvoie.</li>
                    <li>Celui qui ne renvoie pas pioche tout le total et passe son tour. Exemple : +2, puis +2, puis +4 : le suivant pioche 8 cartes.</li>
                </ul>
            </Part>
            <Part title="Cas particuliers">
                <ul>
                    <li>La première carte retournée compte comme si le donneur l'avait posée : un +2 vise le premier joueur (qui peut renvoyer), un Saute le fait
                        passer. Un Demi-tour fait commencer le donneur, dans l'autre sens. Sur un Caméléon retourné, le premier joueur pose ce qu'il veut. Un
                        Caméléon +4 n'est jamais retourné : il retourne dans la pioche.</li>
                    <li>À 2 joueurs, le Demi-tour fait comme un Saute : tu rejoues.</li>
                    <li>Quand un joueur n'a plus qu'une carte, le jeu l'annonce à tout le monde (« Dernière carte ! »).</li>
                    <li>Pioche vide : la défausse est mélangée pour la refaire, sauf la carte du dessus.</li>
                    <li>Tu peux finir sur une carte action. Sur un +2 ou un +4, le suivant pioche quand même.</li>
                </ul>
            </Part>
            <Part title="Fin de partie">
                <p>Le premier qui pose sa dernière carte gagne. Les autres sont classés par les points des cartes qui leur restent en main (le moins de points
                    est le mieux classé, égalité = même place) :</p>
                <ul>
                    <li>un chiffre vaut sa valeur ;</li>
                    <li>+2, Demi-tour et Saute valent 20 ;</li>
                    <li>un Caméléon ou un Caméléon +4 vaut 50.</li>
                </ul>
            </Part>
            <Part title="Sur JokR">
                <ul>
                    <li>Tes cartes qui se posent sont levées : touche-en une pour la poser. Un Caméléon ouvre le choix de la couleur.</li>
                    <li>Touche la pioche (ou « Piocher ») pour piocher. Après une pioche, pose la carte piochée ou touche « Garder ».</li>
                    <li>La défausse est entourée de la couleur en cours ; le cumul en cours s'affiche dessus (+4, +6…). La flèche montre le sens du jeu.</li>
                    <li>En haut, les autres joueurs : leur nombre de cartes, et celui dont c'est le tour, entouré d'or.</li>
                </ul>
            </Part>
            <Part title="Stratégie">
                <Tip>Garde tes Caméléon pour la fin : ils se posent sur tout et te sortent d'une impasse. Mais ne finis pas avec, ils valent 50 points.</Tip>
                <Tip>Quand le joueur suivant n'a plus qu'une ou deux cartes, c'est le moment des +2, des Saute et des Demi-tour.</Tip>
                <Tip>Un joueur qui pioche n'avait sans doute pas la couleur : choisis-la avec ton prochain Caméléon.</Tip>
            </Part>
        </>
    );
}

function MorpionRules() {
    return (
        <>
            <Part title="En bref">
                <p>Deux joueurs, une grille de 3 × 3 cases. Le premier qui aligne <strong>trois de ses signes</strong> gagne.</p>
                <ul className="mrules-facts">
                    <li><b>2</b> joueurs</li>
                    <li><b>1 à 3</b> minutes</li>
                </ul>
            </Part>
            <Part title="Déroulement">
                <ul>
                    <li>Le premier joueur a les <strong>croix (✕)</strong>, le second les <strong>ronds (◯)</strong>.</li>
                    <li>Chacun son tour, on pose son signe dans une case vide. Un signe posé ne bouge plus.</li>
                    <li>Les croix commencent la première partie ; ensuite, celui qui commence change à chaque partie.</li>
                </ul>
            </Part>
            <Part title="Gagner">
                <p>Trois signes alignés en ligne, en colonne ou en diagonale gagnent tout de suite (8 alignements possibles).</p>
                <div className="mrules-examples">
                    <figure><MiniGrid cells="xxxoo    " hot={[0, 1, 2]}/><figcaption>Ligne</figcaption></figure>
                    <figure><MiniGrid cells="o x x xo " hot={[2, 4, 6]}/><figcaption>Diagonale</figcaption></figure>
                </div>
                <p>Les 9 cases remplies sans alignement : <strong>match nul</strong>.</p>
            </Part>
            <Part title="Sur JokR">
                <ul>
                    <li>Touche une case vide pour y jouer. Sur ordinateur, ton signe apparaît en transparent sous la souris.</li>
                    <li>À la fin, la ligne gagnante ressort sur le plateau final.</li>
                </ul>
            </Part>
            <Part title="Stratégie">
                <ul>
                    <li>Le centre est la meilleure case : il fait partie de 4 alignements. Ensuite les coins (3), puis les bords (2).</li>
                    <li>Bloque tout de suite un adversaire qui a deux signes alignés avec la troisième case libre.</li>
                    <li>La « fourchette » gagne : un coup qui crée deux menaces à la fois, l'adversaire n'en bloque qu'une.</li>
                </ul>
                <Tip>bien joué des deux côtés, le morpion finit toujours en match nul. Les erreurs font la différence.</Tip>
            </Part>
        </>
    );
}

function UltimeRules() {
    return (
        <>
            <Part title="En bref">
                <p>Neuf petits morpions rangés en un grand morpion. Gagne des petites grilles, et aligne-en <strong>trois</strong> sur la grande pour gagner.
                    Le piège : la case où tu joues décide où ton adversaire jouera ensuite.</p>
                <ul className="mrules-facts">
                    <li><b>2</b> joueurs</li>
                    <li><b>5 à 15</b> minutes</li>
                </ul>
            </Part>
            <Part title="Le plateau">
                <ul>
                    <li>9 petites grilles de 3 × 3, soit 81 cases, rangées comme les cases d'un morpion.</li>
                    <li>Croix (✕) pour le premier joueur, ronds (◯) pour le second. Les croix commencent la première partie, puis on alterne.</li>
                </ul>
            </Part>
            <Part title="La règle de l'envoi">
                <p>La <strong>position de la case</strong> où tu joues dans sa petite grille désigne la <strong>petite grille</strong> où ton adversaire
                    doit jouer au coup suivant.</p>
                <div className="mrules-examples">
                    <figure><MiniGrid cells="  x      " hot={[2]}/><figcaption>Tu joues en haut à droite…</figcaption></figure>
                    <figure><MiniGrid cells="         " hot={[2]}/><figcaption>… il joue dans la grille en haut à droite</figcaption></figure>
                </div>
                <ul>
                    <li>Le tout premier coup de la partie se joue où l'on veut.</li>
                    <li>Si la grille désignée est <strong>déjà gagnée ou pleine</strong>, l'adversaire joue où il veut, dans n'importe quelle grille pas
                        encore finie.</li>
                </ul>
            </Part>
            <Part title="Gagner une petite grille">
                <ul>
                    <li>Aligner trois signes dans une petite grille la gagne : elle prend ton signe en grand, et on ne peut plus y jouer.</li>
                    <li>Une petite grille remplie sans alignement est neutre : elle ne compte pour personne.</li>
                </ul>
            </Part>
            <Part title="Gagner la partie">
                <p>Trois petites grilles gagnées alignées (ligne, colonne ou diagonale de la grande grille) gagnent la partie.
                    Toutes les petites grilles finies sans alignement : <strong>match nul</strong>.</p>
            </Part>
            <Part title="Sur JokR">
                <ul>
                    <li>Les petites grilles où tu as le droit de jouer sont mises en avant ; les autres sont éteintes.</li>
                    <li>Le dernier coup joué est marqué, pour voir d'où vient l'envoi.</li>
                </ul>
            </Part>
            <Part title="Stratégie">
                <ul>
                    <li>Chaque coup a deux effets : la case que tu prends et la grille où tu envoies l'adversaire. Regarde toujours les deux.</li>
                    <li>N'envoie pas l'adversaire dans une grille où il peut gagner, ni dans une grille finie : il jouerait où il veut.</li>
                    <li>La petite grille du centre compte double : elle fait partie de 4 alignements de la grande grille.</li>
                </ul>
                <Tip>perdre une petite grille n'est pas grave si ça t'en fait gagner une plus utile ailleurs.</Tip>
            </Part>
        </>
    );
}

function QuatreRules() {
    return (
        <>
            <Part title="En bref">
                <p>Une grille debout de 7 colonnes et 6 rangées. On lâche ses jetons dans les colonnes : le premier qui en aligne <strong>quatre</strong> gagne.</p>
                <ul className="mrules-facts">
                    <li><b>2</b> joueurs</li>
                    <li><b>3 à 10</b> minutes</li>
                </ul>
            </Part>
            <Part title="Déroulement">
                <ul>
                    <li>Le premier joueur a les jetons <strong>jaunes</strong>, le second les <strong>rouges</strong>. Les jaunes commencent la première
                        partie, puis on alterne.</li>
                    <li>À ton tour, choisis une colonne qui n'est pas pleine : ton jeton tombe tout en bas, sur la pile.</li>
                </ul>
            </Part>
            <Part title="Gagner">
                <ul>
                    <li>Quatre jetons de ta couleur alignés à l'horizontale, à la verticale ou en diagonale gagnent tout de suite. Une ligne de cinq ou plus compte
                        aussi.</li>
                    <li>Les 42 cases remplies sans alignement : <strong>match nul</strong>.</li>
                </ul>
            </Part>
            <Part title="Sur JokR">
                <ul>
                    <li>Touche une colonne n'importe où pour y lâcher ton jeton. Sur ordinateur, il attend au-dessus de la colonne survolée.</li>
                    <li>À la fin, l'alignement gagnant ressort.</li>
                </ul>
            </Part>
            <Part title="Stratégie">
                <ul>
                    <li>La colonne du milieu est la plus forte : c'est elle qui sert au plus grand nombre d'alignements.</li>
                    <li>Avant de jouer, regarde la case juste au-dessus de ton jeton : si elle fait gagner l'adversaire, tu viens de la lui offrir.</li>
                    <li>Prépare deux menaces l'une au-dessus de l'autre, ou deux en même temps : l'adversaire ne pourra en bloquer qu'une.</li>
                </ul>
                <Tip>une menace placée sur une rangée encore vide en dessous est une arme pour plus tard : personne n'ose jouer juste en dessous.</Tip>
            </Part>
        </>
    );
}

function YamsRules() {
    return (
        <>
            <Part title="En bref">
                <p>Cinq dés, trois lancers par tour, une feuille de 13 cases à remplir. Quand toutes les feuilles sont pleines, le plus gros total gagne.</p>
                <ul className="mrules-facts">
                    <li><b>2 à 6</b> joueurs</li>
                    <li><b>13</b> tours chacun</li>
                    <li><b>10 à 30</b> minutes</li>
                </ul>
            </Part>
            <Part title="Un tour">
                <ol>
                    <li><strong>Lance</strong> les cinq dés.</li>
                    <li>Garde ceux qui t'intéressent et relance les autres. Tu as droit à <strong>{YAMS_ROLLS} lancers</strong> en tout ; tu peux t'arrêter avant.
                        Un dé gardé peut être relâché au lancer suivant.</li>
                    <li><strong>Inscris</strong> tes dés dans une case vide de ta feuille. C'est obligatoire : si rien ne va, tu dois quand même choisir une case,
                        qui vaudra 0 (on dit qu'on la « raye »).</li>
                </ol>
                <p>Exemple : <Dice values={[5, 5, 2, 5, 6]} kept={[0, 1, 3]}/> on garde les trois 5 et on relance le 2 et le 6.</p>
                <p>Puis c'est au joueur suivant. Celui qui commence change à chaque partie.</p>
            </Part>
            <Part title="La feuille de score">
                <table className="mrules-table">
                    <thead>
                    <tr><th>Case</th><th>Il faut</th><th>Points</th></tr>
                    </thead>
                    <tbody>
                    <tr className="group"><td colSpan={3}>Partie haute</td></tr>
                    <tr><td>As, Deux… Six</td><td>des dés de ce chiffre</td><td>la somme de ces dés <small>(trois 4 = 12)</small></td></tr>
                    <tr><td>Prime</td><td>{YAMS_BONUS_AT} points ou plus dans la partie haute</td><td>+{YAMS_BONUS}</td></tr>
                    <tr className="group"><td colSpan={3}>Partie basse</td></tr>
                    <tr><td>Brelan</td><td>3 dés identiques <Dice values={[4, 4, 4, 1, 6]}/></td><td>la somme des 5 dés</td></tr>
                    <tr><td>Carré</td><td>4 dés identiques <Dice values={[2, 2, 2, 2, 5]}/></td><td>la somme des 5 dés</td></tr>
                    <tr><td>Full</td><td>3 identiques + 2 identiques <Dice values={[3, 3, 3, 6, 6]}/></td><td>25</td></tr>
                    <tr><td>Petite suite</td><td>4 dés qui se suivent <Dice values={[1, 2, 3, 4, 4]}/></td><td>30</td></tr>
                    <tr><td>Grande suite</td><td>5 dés qui se suivent <Dice values={[2, 3, 4, 5, 6]}/></td><td>40</td></tr>
                    <tr><td>Yams</td><td>5 dés identiques <Dice values={[6, 6, 6, 6, 6]}/></td><td>50</td></tr>
                    <tr><td>Chance</td><td>rien</td><td>la somme des 5 dés</td></tr>
                    </tbody>
                </table>
            </Part>
            <Part title="Cas particuliers">
                <ul>
                    <li>La prime vaut le coup : {YAMS_BONUS_AT} points, c'est exactement trois dés de chaque chiffre (3 + 6 + 9 + 12 + 15 + 18).</li>
                    <li>Un Yams compte aussi comme Brelan ou Carré (la somme des 5 dés), mais <strong>pas comme Full</strong> : le Full demande deux chiffres
                        différents.</li>
                    <li>Une grande suite compte aussi comme petite suite.</li>
                    <li>Un second Yams ne rapporte rien de plus : une fois la case Yams remplie (ou rayée), il faut l'inscrire ailleurs.</li>
                    <li>Les dés sont dans l'ordre que tu veux : <Dice values={[4, 1, 3, 2, 6]}/> est une petite suite.</li>
                </ul>
            </Part>
            <Part title="Fin de partie">
                <p>La partie finit quand toutes les feuilles sont pleines. Total = partie haute + prime + partie basse. Le plus gros total gagne ; les ex æquo
                    partagent la place. À partir de trois joueurs, le résultat s'affiche en podium.</p>
            </Part>
            <Part title="Sur JokR">
                <ul>
                    <li>« Lancer les dés » lance pour de vrai : les dés roulent sur le tapis, et leur valeur n'est connue qu'une fois arrêtés.</li>
                    <li>Touche un dé pour le garder (il se range en bas du tapis), touche-le encore pour le relâcher. Tout le monde voit tes dés gardés.</li>
                    <li>Dans ta colonne, les cases vides montrent les points qu'elles te rapporteraient avec ces dés : touche-en une pour l'inscrire.</li>
                    <li>Les dés sont ceux du joueur dont c'est le tour (ceux qu'il a choisis dans la boutique).</li>
                </ul>
            </Part>
            <Part title="Stratégie">
                <ul>
                    <li>Vise la prime : dans la partie haute, trois dés d'un chiffre suffisent. Quatre 6 compensent un As raté.</li>
                    <li>Garde la Chance pour un mauvais tour : c'est la case la plus sûre.</li>
                    <li>Si tu dois rayer, raye une case difficile (Yams, As) plutôt qu'une case qui rapporte souvent.</li>
                    <li>Avec une paire au premier lancer, garde-la : brelan, full et carré deviennent possibles.</li>
                </ul>
            </Part>
        </>
    );
}

function FootRules() {
    return (
        <>
            <Part title="En bref">
                <p>Chacun lance ses palets pour pousser le ballon dans le but d'en face. Le premier à <strong>3 buts</strong> gagne.</p>
                <ul className="mrules-facts">
                    <li><b>2</b> joueurs</li>
                    <li><b>6</b> palets chacun</li>
                    <li><b>5 à 10</b> minutes</li>
                </ul>
            </Part>
            <Part title="Les formations">
                <p>Avant le match, chacun choisit deux formations, sans voir celles de l'autre :</p>
                <ul>
                    <li>une pour <strong>quand tu engages</strong>, avec tes palets plus haut sur le terrain ;</li>
                    <li>une pour <strong>quand l'autre engage</strong>, plus près de ton but.</li>
                </ul>
                <p>Il y en a quatre : {FORMATIONS.join(", ")}. Le premier chiffre est le gardien, puis viennent les lignes, de la défense à l'attaque.
                    Sans choix au bout de 30 secondes, c'est le {DEFAULT_FORMATIONS.attack}.</p>
            </Part>
            <Part title="Un tour">
                <ul>
                    <li>Lance <strong>un de tes palets</strong>, gardien compris. Il peut pousser le ballon, un autre palet, ou juste aller se placer.</li>
                    <li>Rien ne sort du terrain : ballon et palets rebondissent sur les murs.</li>
                    <li>Quand tout s'est arrêté, c'est à l'adversaire, sauf si tu as réussi une passe.</li>
                    <li>Tu as <strong>25 secondes</strong> pour tirer. Ensuite, ton tour passe.</li>
                </ul>
            </Part>
            <Part title="La passe">
                <p>Si le ballon touche <strong>deux de tes palets différents</strong> pendant ton tir, la passe est réussie : il <strong>se colle</strong> au
                    deuxième, qui se replace derrière lui, face au but, et <strong>tu rejoues</strong>. Peu importe s'il touche un mur ou un adversaire entre les deux. Tu as droit à <strong>2 passes d'affilée</strong>, puis un
                    dernier tir : une passe de plus ne fait plus rejouer.</p>
            </Part>
            <Part title="Les buts">
                <ul>
                    <li>Le but compte quand <strong>tout le ballon</strong> a passé la ligne.</li>
                    <li>Tout le monde se replace, et <strong>celui qui a encaissé engage</strong>.</li>
                    <li>Un but contre son camp compte pour l'adversaire.</li>
                    <li>Il n'y a pas de match nul : on joue jusqu'au dernier but.</li>
                </ul>
            </Part>
            <Part title="Sur JokR">
                <ul>
                    <li><strong>Tirer</strong> : prends un de tes palets, tire-le en arrière comme un lance-pierre, puis lâche. La flèche montre où il part ; plus elle
                        est longue, plus le tir est fort.</li>
                    <li><strong>Annuler</strong> : ramène le doigt sur ton point de départ avant de lâcher.</li>
                    <li><strong>Près d'un bord</strong> : touche le palet pour le choisir, puis tire en arrière depuis n'importe où sur le terrain.</li>
                    <li>Ton but est toujours à gauche, ou en bas sur téléphone en portrait.</li>
                    <li>Au clavier : 1 à 6 pour choisir un palet, les flèches pour viser, Entrée pour tirer.</li>
                </ul>
            </Part>
            <Part title="Stratégie">
                <Tip>Une petite passe avant de tirer te donne un deuxième tir, souvent bien mieux placé que le premier.</Tip>
                <ul>
                    <li>Pas de tir possible ? Mets un palet entre le ballon et ton but.</li>
                    <li>Un tir fort qui rate renvoie souvent le ballon vers ton propre but.</li>
                </ul>
            </Part>
        </>
    );
}

function BillardRules() {
    return (
        <>
            <Part title="En bref">
                <p>Le jeu de la 8 : chaque joueur rentre ses sept billes, rouges ou jaunes, puis la <strong>noire</strong>. Celui qui rentre la noire en
                    règle gagne.</p>
                <ul className="mrules-facts">
                    <li><b>2</b> joueurs</li>
                    <li><b>5 à 15</b> minutes</li>
                </ul>
            </Part>
            <Part title="Le matériel">
                <ul>
                    <li>Une table de bar (7 pieds) aux mesures officielles, avec 6 poches : 4 dans les coins et 2 au milieu des grands côtés.</li>
                    <li>La blanche, 7 billes <strong className="mrules-red">rouges</strong>, 7 billes <strong className="mrules-yellow">jaunes</strong> et la
                        <strong> noire</strong> (la 8).</li>
                    <li>Les 15 billes sont en triangle : la noire au centre, une rouge et une jaune aux deux coins du fond, les autres au hasard.</li>
                </ul>
            </Part>
            <Part title="La casse">
                <ul>
                    <li>Le joueur qui casse place la blanche où il veut <strong>derrière la ligne de casse</strong> (le premier quart de la table), puis
                        tire dans le triangle. Celui qui casse change à chaque partie.</li>
                    <li>Une bille rentrée à la casse sans faute fait rejouer, mais la table reste ouverte : personne n'a encore de couleur.</li>
                    <li>La noire rentrée à la casse ne fait pas perdre : elle est replacée sur son point, au fond de la table.</li>
                    <li>Les fautes comptent aussi à la casse.</li>
                </ul>
            </Part>
            <Part title="Les couleurs">
                <ul>
                    <li>Après la casse, la table est <strong>ouverte</strong> : tu peux viser n'importe quelle bille, sauf toucher la noire en premier.</li>
                    <li>Le premier joueur qui rentre une bille sans faute prend <strong>sa couleur</strong> (celle de la première bille rentrée) ; l'autre
                        joueur prend l'autre couleur.</li>
                    <li>Ensuite, tu dois toujours toucher une bille de ta couleur en premier.</li>
                </ul>
            </Part>
            <Part title="Rejouer ou passer la main">
                <ul>
                    <li>Tu rejoues tant que tu rentres au moins une bille de ta couleur sans faire de faute.</li>
                    <li>Sinon, c'est à l'adversaire. Une bille de sa couleur rentrée par toi reste rentrée : tu l'as aidé.</li>
                </ul>
            </Part>
            <Part title="Les fautes">
                <ol>
                    <li>La <strong>blanche tombe</strong> dans une poche.</li>
                    <li>La blanche ne <strong>touche aucune bille</strong>.</li>
                    <li>La <strong>première bille touchée</strong> n'est pas la bonne : pas de ta couleur, pas la noire quand tu joues la noire, ou la noire
                        quand la table est ouverte.</li>
                    <li>Après le contact, <strong>aucune bille n'est rentrée et aucune ne touche une bande</strong>.</li>
                </ol>
                <p>Après une faute, la main passe et l'adversaire a la <strong>blanche en main</strong> : il la pose où il veut sur la table avant de
                    tirer.</p>
            </Part>
            <Part title="La noire">
                <ul>
                    <li>Quand toutes tes billes sont rentrées, tu joues la noire : c'est elle que tu dois toucher en premier.</li>
                    <li>Rentre la noire sans faute : <strong>tu gagnes</strong>.</li>
                    <li>Tu <strong>perds tout de suite</strong> si tu rentres la noire avant d'avoir fini ta couleur, ou en faisant une faute (par exemple si la
                        blanche tombe aussi).</li>
                </ul>
            </Part>
            <Part title="Différences avec le billard officiel">
                <ul>
                    <li>Pas besoin d'annoncer la poche de la noire, sauf si le chef l'a réglé ainsi.</li>
                    <li>La casse n'a pas d'obligation (pas de nombre de billes à envoyer en bande).</li>
                    <li>Pas de temps limité pour jouer.</li>
                </ul>
            </Part>
            <Part title="Sur JokR">
                <ul>
                    <li><strong>Viser</strong> : touche la table là où tu veux envoyer la blanche, glisse pour ajuster, et tourne la molette à côté de la table pour
                        affiner au millimètre. La ligne de visée montre où partira la bille touchée.</li>
                    <li><strong>Tirer</strong> : tire la jauge de puissance vers le bas, puis lâche. Plus tu tires, plus le coup est fort.</li>
                    <li><strong>Blanche en main</strong> : fais-la glisser où tu veux avant de viser.</li>
                    <li>L'<strong>œil</strong>, en haut à droite, montre ou cache les lignes de visée.</li>
                    <li>Sur téléphone en portrait, la table est debout.</li>
                </ul>
            </Part>
            <Part title="Les effets">
                <p>Touche la petite blanche au-dessus de la molette pour choisir où la queue frappe la blanche :</p>
                <ul>
                    <li><strong>En haut (coulé)</strong> : après le choc, la blanche continue et suit la bille touchée.</li>
                    <li><strong>En bas (rétro)</strong> : après le choc, la blanche revient en arrière.</li>
                    <li><strong>Sur le côté (latéral)</strong> : à chaque bande, la blanche part un peu de ce côté, de moins en moins.</li>
                </ul>
                <p>L'effet s'use en roulant : sur une longue distance, il en reste moins au moment du choc.</p>
            </Part>
            <Part title="Stratégie">
                <ul>
                    <li>Pense au coup suivant : un bon coup rentre une bille <em>et</em> laisse la blanche bien placée pour la prochaine.</li>
                    <li>Ne garde pas pour la fin une bille collée à une bande ou cachée : débloque-la tôt.</li>
                    <li>Sans bon coup, joue la sécurité : touche ta bille et laisse la blanche là où l'adversaire sera gêné. Attention à toucher une bande,
                        sinon c'est une faute.</li>
                </ul>
                <Tip>le rétro est le meilleur ami de la casse : la blanche reste au milieu au lieu de filer dans une poche.</Tip>
            </Part>
        </>
    );
}

function PokerRules() {
    return (
        <>
            <Part title="En bref">
                <p>Gagne les jetons des autres, avec la meilleure main ou en les faisant se coucher. La table s'arrête quand un seul joueur a encore des
                    jetons, ou quand le chef l'arrête.</p>
                <ul className="mrules-facts">
                    <li><b>{POKER_MIN_PLAYERS} à {POKER_MAX_PLAYERS}</b> joueurs</li>
                    <li><b>52</b> cartes</li>
                    <li><b>{POKER_TURN_MS / 1000} s</b> pour parler</li>
                </ul>
            </Part>
            <Part title="Crédits et cave">
                <ul>
                    <li>Pour des <strong>crédits</strong> : chacun accepte la cave, la même pour tous. Elle est retirée de ton compte au lancement et devient tes jetons.</li>
                    <li>Tu ne peux pas perdre plus que ta cave. Tu repars avec les jetons qu'il te reste, quand tu veux (« Quitter la table ») ou à la fin.</li>
                    <li>Ce que tu as déjà misé dans la main en cours reste au pot si tu pars.</li>
                    <li>Il faut un compte d'au moins {POKER_ACCOUNT_DAYS} jours, et les robots ne jouent jamais pour des crédits.</li>
                    <li><strong>Avec de faux jetons</strong> : personne ne dépense ni ne gagne de crédits, entre amis, avec des robots et des invités si tu veux.</li>
                </ul>
            </Part>
            <Part title="Fermé, à l'ancienne">
                <ol>
                    <li>Chacun met l'<strong>ante</strong> (1 % de la cave) et reçoit 5 cartes cachées.</li>
                    <li>Premier tour de mises.</li>
                    <li>Chacun change jusqu'à {POKER_MAX_DISCARDS} cartes, une seule fois.</li>
                    <li>Dernier tour de mises, puis on montre.</li>
                </ol>
            </Part>
            <Part title="Texas Hold'em">
                <ol>
                    <li>Les deux joueurs après le donneur mettent la <strong>petite</strong> et la <strong>grande blind</strong> (1 % et 2 % de la cave). À deux, le donneur met la petite.</li>
                    <li>Chacun reçoit 2 cartes cachées, et on mise.</li>
                    <li>3 cartes communes arrivent, puis une quatrième, puis une cinquième, avec un tour de mises à chaque fois.</li>
                    <li>Ta main : les 5 meilleures cartes parmi tes 2 et les 5 communes.</li>
                </ol>
            </Part>
            <Part title="Miser">
                <ul>
                    <li><strong>Parole</strong> : tu ne mises rien, si personne n'a misé. <strong>Suivre</strong> : tu mets autant que la mise en cours.</li>
                    <li><strong>Relancer</strong> : au moins autant que la dernière relance, jusqu'à tous tes jetons (<strong>tapis</strong>).</li>
                    <li>Avec un tapis plus petit que la mise, tu ne joues que ta part : le reste forme un autre pot, entre les autres. Ce que personne ne suit est rendu.</li>
                    <li>Sans réponse à temps, tu passes si c'est gratuit, sinon tu te couches. Tu n'es plus servi jusqu'à « Je suis là ».</li>
                </ul>
            </Part>
            <Part title="Les mains, de la meilleure à la moins bonne">
                <ol>
                    <li><strong>Quinte flush</strong> : cinq cartes qui se suivent, de la même couleur</li>
                    <li><strong>Carré</strong> : quatre cartes de même valeur</li>
                    <li><strong>Full</strong> : un brelan et une paire</li>
                    <li><strong>Couleur</strong> : cinq cartes de la même couleur</li>
                    <li><strong>Quinte</strong> : cinq cartes qui se suivent ; l'as va aussi avant le 2</li>
                    <li><strong>Brelan</strong> : trois cartes de même valeur</li>
                    <li><strong>Double paire</strong></li>
                    <li><strong>Paire</strong></li>
                    <li><strong>Carte haute</strong></li>
                </ol>
                <p>À main égale, les cartes les plus fortes départagent. Si tout est pareil, le pot est partagé.</p>
            </Part>
        </>
    );
}

// Mise en crédits, dans tous les jeux sauf le poker (qui a sa cave)
function BetRules() {
    return (
        <Part title="Miser des crédits">
            <ul>
                <li>Le chef peut fixer une <strong>mise</strong>, la même pour tous. Chacun doit l'accepter ; les autres regardent.</li>
                <li>Le gagnant prend <strong>tout le pot</strong>. En cas d'égalité pour la première place, les premiers se le partagent. Match nul : chacun reprend sa mise.</li>
                <li>Dans un match en plusieurs victoires, la mise se joue à la fin du match.</li>
                <li>Quitter en pleine partie, c'est <strong>perdre sa mise</strong>. À deux, l'autre gagne ; à plusieurs, un robot finit la partie à ta place, sans pouvoir gagner le pot.</li>
                <li>Un coup se joue en 90 secondes, sinon un robot le joue pour toi. Le chef ne peut pas annuler la partie.</li>
                <li>Il faut un compte d'au moins {POKER_ACCOUNT_DAYS} jours, et aucun robot dans les places.</li>
            </ul>
        </Part>
    );
}

function RoomRules({duel, table}: { duel: boolean; table: boolean }) {
    return (
        <Part title="Dans le salon">
            <ul>
                <li>Le <strong>chef</strong> (la couronne) choisit le jeu, ses réglages, et lance la partie. S'il s'en va, le plus ancien membre devient chef.</li>
                <li>Les places vont aux premiers arrivés ; les autres <strong>regardent</strong> la partie. Le chef peut faire jouer un spectateur à la place
                    d'un joueur.</li>
                <li>Le chef peut ajouter des <strong>robots</strong> dans les places libres, de {BOT_LEVELS[0]} à {BOT_LEVELS[BOT_LEVELS.length - 1]}
                    ({BOT_LEVELS.join(", ")}).</li>
                <li>{duel ? "Le chiffre à côté de chaque joueur compte les parties gagnées dans ce salon ; les matchs nuls sont comptés à part."
                    : "Le chiffre à côté de chaque joueur compte les parties gagnées dans ce salon."} Changer de jeu remet ces compteurs à zéro.</li>
                {!table && <li>Celui qui commence change à chaque partie (ou selon le réglage « Qui commence »).</li>}
                {table ? <li>Le chef peut arrêter la table (bouton « Salon ») : la main en cours se finit d'abord.</li> : <li>Sans mise, si un joueur quitte le salon en pleine partie, la partie s'arrête sans gagnant et tout le monde revient au salon. Le chef peut aussi
                    arrêter la partie (bouton « Salon »), par exemple pour changer de jeu.</li>}
                <li>Un salon où plus personne n'est connecté se ferme au bout d'un quart d'heure.</li>
            </ul>
        </Part>
    );
}

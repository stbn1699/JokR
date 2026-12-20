import "./GameGrid.scss";
import {GAME_TYPES, groupGamesByType} from "../../Services/gameTypes.ts";

/**
 * Choix d'un jeu au doigt, dans une feuille (Sheet.tsx) : tous les jeux rangés par famille, avec leur nom sous l'icône
 * (pas de survol sur téléphone pour le lire). Utilisé par le défi à un·e ami·e (Social) et les classements.
 */
export default function GameGrid({games, selected, onSelect}: {
    games: { code: string; name: string }[];
    selected: string | undefined;
    onSelect: (code: string) => void;
}) {
    return (
        <div className="game-grid">
            {groupGamesByType(games).map(({type, games: family}) => {
                const {label, icon: Icon} = GAME_TYPES[type];
                return (
                    <section key={type}>
                        <h4><Icon aria-hidden/> {label}</h4>
                        <div className="game-grid-games">
                            {family.map(g => (
                                <button key={g.code} type="button" aria-pressed={g.code === selected}
                                        className={g.code === selected ? "selected" : ""} onClick={() => onSelect(g.code)}>
                                    <img src={`/gameIcons/${g.code}.svg`} alt=""/>
                                    <span>{g.name}</span>
                                </button>
                            ))}
                        </div>
                    </section>
                );
            })}
        </div>
    );
}

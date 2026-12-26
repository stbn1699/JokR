import "./Rules.scss";
import {useLayoutEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import type {RoomGameCode} from "../../../Services/multi.service.ts";
import Sheet from "../../Sheet/Sheet.tsx";
import {MULTI_GAMES} from "../multiGames.ts";
import GameRules from "./GameRules.tsx";

/**
 * Fenêtre des règles d'un jeu du multijoueur : feuille du bas sur téléphone, fenêtre au centre sur ordinateur.
 * En haut, les jeux (pour lire les règles d'un autre), puis le jeu ouvert et son sommaire : un appui sur une partie y
 * fait défiler les règles (GameRules).
 * Rendue dans <body> : ouverte depuis la barre du salon (floutée, donc cadre des éléments fixés), elle y serait coincée.
 */

// settings : réglages du salon, pour le jeu `game` (absent : hors d'un salon)
type RulesDialogProps = { game: RoomGameCode; settings?: Record<string, string>; onClose: () => void };

export default function RulesDialog({game: initial, settings, onClose}: RulesDialogProps) {
    const [game, setGame] = useState(initial);
    const info = MULTI_GAMES.find(g => g.code === game)!;
    const body = useRef<HTMLDivElement>(null);
    const [parts, setParts] = useState<string[]>([]);

    // sommaire : les parties affichées ; on revient en haut en changeant de jeu
    useLayoutEffect(() => {
        const root = body.current;
        if (!root) return;
        setParts([...root.querySelectorAll<HTMLElement>(".mrules-part")].map(p => p.dataset.title ?? ""));
        root.closest(".sheet-body")?.scrollTo({top: 0});
        // l'onglet du jeu ouvert, visible dans la rangée des jeux
        const tab = root.closest(".sheet-body")?.querySelector<HTMLElement>(".mrules-games .on");
        tab?.parentElement?.scrollTo({left: tab.offsetLeft - tab.parentElement.offsetLeft - (tab.parentElement.clientWidth - tab.offsetWidth) / 2, behavior: "smooth"});
    }, [game]);

    const goTo = (i: number) => body.current?.querySelectorAll(".mrules-part")[i]?.scrollIntoView({behavior: "smooth", block: "start"});

    return createPortal(
        <Sheet label={`Règles : ${info.name}`} title="Règles du jeu" className="mrules-veil" onClose={onClose}>
            <div className="mrules-games" role="tablist" aria-label="Jeux">
                {MULTI_GAMES.filter(g => g.code).map(g => (
                    <button key={g.name} type="button" role="tab" aria-selected={g.code === game} className={g.code === game ? "on" : ""}
                            onClick={() => setGame(g.code!)}>
                        <img src={g.icon} alt="" draggable={false}/>
                        <span>{g.name}</span>
                    </button>
                ))}
            </div>
            <div className="mrules-head">
                <img src={info.icon} alt="" draggable={false}/>
                <div>
                    <h2>{info.name}</h2>
                    <p>{info.text}</p>
                </div>
            </div>
            <nav className="mrules-toc" aria-label="Sommaire">
                {parts.map((title, i) => <button key={title} type="button" onClick={() => goTo(i)}>{title}</button>)}
            </nav>
            <div className="mrules-body" ref={body}>
                <GameRules game={game} settings={game === initial ? settings : undefined}/>
            </div>
        </Sheet>,
        document.body,
    );
}

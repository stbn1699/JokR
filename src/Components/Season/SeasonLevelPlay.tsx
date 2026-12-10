/**
 * Partie d'un niveau de saison (/saison/niveaux/:slot, voir backend/src/utils/seasonLevels.ts) : le jeu du niveau,
 * chargé comme un niveau du mode Niveaux (LevelPlay), avec `levelInfo.season` pour qu'il se commence et se fête comme
 * un niveau de saison. Un niveau pas encore jouable renvoie à la carte.
 */

import {useEffect, useState} from "react";
import {Navigate, useParams} from "react-router-dom";
import {useAuth} from "../../Context/authContext.ts";
import {type SeasonLevels, seasonService} from "../../Services/season.service.ts";
import {GAMES} from "../Levels/levelGames.ts";
import {SEASON_LEVELS_PATH} from "../Levels/levelTarget.ts";
import Loader from "../Loader/Loader.tsx";

export default function SeasonLevelPlay() {
    const {slot: param = ""} = useParams<{ slot: string }>();
    const slotNumber = Number(param);
    const auth = useAuth();
    const [data, setData] = useState<SeasonLevels | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!auth.isLoggedIn) return;
        const controller = new AbortController();
        seasonService.levels(controller.signal).then(setData).catch(() => {
            if (!controller.signal.aborted) setFailed(true);
        });
        return () => controller.abort();
    }, [auth.isLoggedIn]);

    if (!auth.isLoggedIn || failed) return <Navigate to={SEASON_LEVELS_PATH} replace/>;
    if (!data) return <Loader label="Chargement du niveau…"/>;
    if (data.season === null) return <Navigate to={SEASON_LEVELS_PATH} replace/>;
    const slot = data.slots.find(s => s.slot === slotNumber);
    const Game = slot?.game ? GAMES[slot.game] : undefined;
    if (!slot || !Game || (!slot.playable && !auth.adminMode)) return <Navigate to={SEASON_LEVELS_PATH} replace/>;

    // key : un autre niveau recharge une partie neuve ; tutorial null : jamais une leçon
    return <Game key={slot.slot} level={slot.slot} levelInfo={{
        count: null, tutorial: null,
        season: {id: data.season, slot: slot.slot, world: slot.world, index: slot.index, boss: slot.boss},
    }}/>;
}

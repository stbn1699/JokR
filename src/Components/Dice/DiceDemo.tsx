import {useState} from "react";
import {FaDiceFive} from "react-icons/fa";
import type {DiceSkin} from "../../Services/diceSkins.ts";
import type {YamsFelt} from "../../Services/yamsFelts.ts";
import type {DicePose, YamsThrow} from "../../../backend/src/utils/yamsDice.ts";
import {simulateThrow} from "../../../backend/src/utils/yamsThrow.ts";
import DiceTable3D from "./DiceTable3D.tsx";

/**
 * Essai des dés ou d'un tapis (fiche de la boutique) : cinq dés lancés sur le tapis, comme au Yams. Ici, le lancer est simulé
 * par le navigateur (au Yams, c'est le serveur qui lance).
 */

const ALL = [0, 1, 2, 3, 4];

type Throw = { shot: YamsThrow | null; dice: number[]; poses: DicePose[] | null };

export default function DiceDemo({skin, felt}: { skin: DiceSkin; felt: YamsFelt }) {
    const [state, setState] = useState<Throw>({shot: null, dice: [0, 0, 0, 0, 0], poses: null});
    const [rolling, setRolling] = useState(false);
    const roll = () => {
        const {values, poses, frames} = simulateThrow(ALL, [], Math.random);
        setRolling(true);
        setState(s => ({shot: {id: (s.shot?.id ?? 0) + 1, dice: ALL, frames}, dice: values, poses}));
    };
    return (
        <div className="shop-dice-preview">
            <DiceTable3D dice={state.dice} kept={[false, false, false, false, false]} throw={state.shot} poses={state.poses} skin={skin} felt={felt}
                         onSettled={() => setRolling(false)} empty="Lance-les pour les essayer"/>
            <button type="button" className="shop-button use" onClick={roll} disabled={rolling}><FaDiceFive aria-hidden/> Lancer les dés</button>
        </div>
    );
}

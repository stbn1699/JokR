/**
 * Yams dans la boutique : les dés (vignette : un dé posé de biais) et les tapis (vignette : le tapis avec un dé).
 * L'aperçu de la fiche lance cinq dés sur le tapis, comme au Yams : les dés montrés sur mon tapis, ou mes dés sur
 * le tapis montré.
 */

import {lazy, Suspense} from "react";
import Die3D from "../Dice/Die3D.tsx";
import {type DiceSkin, diceSkin} from "../../Services/diceSkins.ts";
import {feltVars, type YamsFelt, yamsFelt} from "../../Services/yamsFelts.ts";
import {useMyStyle} from "../../Services/gameStyles.ts";

// Vignette : un dé sur un fond de feutre
export function DiceThumb({skin}: { skin: DiceSkin }) {
    return (
        <span className="shop-art-fill shop-dice-thumb">
            <Die3D value={5} skin={skin}/>
        </span>
    );
}

// Vignette d'un tapis : le cadre et le feutre, avec un de mes dés
export function FeltThumb({felt}: { felt: YamsFelt }) {
    const skin = diceSkin(useMyStyle("dice-skin"));
    return (
        <span className="shop-art-fill shop-felt-thumb" style={feltVars(felt)}>
            <span className="shop-felt-thumb-felt"><Die3D value={3} skin={skin}/></span>
        </span>
    );
}

// Aperçu : cinq dés lancés sur le tapis (la 3D et la physique ne sont chargées qu'ici)
const DiceDemo = lazy(() => import("../Dice/DiceDemo.tsx"));

export function DicePreview({skin}: { skin: DiceSkin }) {
    const felt = yamsFelt(useMyStyle("yams-felt"));
    return <Suspense fallback={<div className="shop-dice-preview"/>}><DiceDemo skin={skin} felt={felt}/></Suspense>;
}

export function FeltPreview({felt}: { felt: YamsFelt }) {
    const skin = diceSkin(useMyStyle("dice-skin"));
    return <Suspense fallback={<div className="shop-dice-preview"/>}><DiceDemo skin={skin} felt={felt}/></Suspense>;
}

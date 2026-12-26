/**
 * Dés du Yams dans Personnaliser et le passe de saison : la vignette (un dé posé de biais), et l'aperçu qui en lance
 * cinq sur le tapis, comme au Yams.
 */

import {lazy, Suspense} from "react";
import Die3D from "../Dice/Die3D.tsx";
import type {DiceSkin} from "../../Services/diceSkins.ts";
import {YAMS_FELT} from "../../Services/yamsFelts.ts";

// Vignette : un dé sur un fond de feutre
export function DiceThumb({skin}: { skin: DiceSkin }) {
    return (
        <span className="shop-art-fill shop-dice-thumb">
            <Die3D value={5} skin={skin}/>
        </span>
    );
}

// Aperçu : cinq dés lancés sur le tapis (la 3D et la physique ne sont chargées qu'ici)
const DiceDemo = lazy(() => import("../Dice/DiceDemo.tsx"));

export function DicePreview({skin}: { skin: DiceSkin }) {
    return <Suspense fallback={<div className="shop-dice-preview"/>}><DiceDemo skin={skin} felt={YAMS_FELT}/></Suspense>;
}

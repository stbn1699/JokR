/**
 * Décors en photo : une photo Unsplash couvre l'écran à la place du décor dessiné, sous un léger voile sombre
 * pour que la carte et les textes restent lisibles, avec le nom du photographe en bas à gauche.
 * Chaque monde a plusieurs photos (photos.ts) : les flèches à côté du crédit passent de l'une à l'autre, et le
 * navigateur retient la photo choisie pour chaque monde (usePhoto.ts).
 * Pour l'essai, l'image vient directement du serveur d'images d'Unsplash, à la taille de l'écran.
 */

import "./PhotoBackdrop.scss";
import type {PhotoChoice} from "./usePhoto.ts";

export type Photo = {
    // identifiant de l'image sur images.unsplash.com (photo-…)
    image: string;
    author: string;
    // page de la photo sur Unsplash
    page: string;
};

const WIDTHS = [960, 1600, 2400];
const url = (photo: Photo, width: number) => `https://images.unsplash.com/${photo.image}?w=${width}&q=75&auto=format&fit=crop`;
const referral = "utm_source=jokr&utm_medium=referral";

export function PhotoLayer({photo}: { photo: Photo }) {
    return (
        <>
            {/* key : une nouvelle photo remplace l'ancienne au lieu de se charger par-dessus */}
            <img key={photo.image} className="photo-layer" src={url(photo, 1600)}
                 srcSet={WIDTHS.map(w => `${url(photo, w)} ${w}w`).join(", ")} sizes="100vw" alt=""/>
            <div className="photo-veil"/>
        </>
    );
}

export function PhotoCredit({choice}: { choice: PhotoChoice }) {
    const {photo, index, count, step} = choice;
    return (
        <div className="photo-credit">
            {count > 1 && <button type="button" onClick={() => step(-1)} aria-label="Fond précédent" title="Fond précédent">‹</button>}
            <p>
                Photo : <a href={`${photo.page}?${referral}`} target="_blank" rel="noreferrer">{photo.author}</a>
                {" "}sur <a href={`https://unsplash.com/?${referral}`} target="_blank" rel="noreferrer">Unsplash</a>
                {count > 1 && <span className="photo-count"> · {index + 1}/{count}</span>}
            </p>
            {count > 1 && <button type="button" onClick={() => step(1)} aria-label="Fond suivant" title="Fond suivant">›</button>}
        </div>
    );
}

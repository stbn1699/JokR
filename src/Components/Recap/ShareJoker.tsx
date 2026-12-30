/**
 * Feuille « Partager mon Joker » : aperçu de l'image, pseudo affiché ou non, puis le menu de partage du téléphone
 * (ou l'enregistrement de l'image quand le navigateur ne sait pas partager un fichier).
 * L'image est prête avant le toucher : l'iPhone n'ouvre le partage que juste après.
 */

import {useEffect, useRef, useState} from "react";
import {FaDownload, FaShareAlt} from "react-icons/fa";
import type {Recap} from "../../../backend/src/utils/recap.ts";
import {drawJokerImage} from "./recapImage.ts";

function canShare(file: File): boolean {
    return typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({files: [file]});
}

export default function ShareJoker({recap, name, onClose}: { recap: Recap; name: string; onClose: () => void }) {
    const [withName, setWithName] = useState(true);
    const [image, setImage] = useState<{ file: File; url: string } | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const dialogRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        dialogRef.current?.focus();
    }, []);

    useEffect(() => {
        let url: string | null = null;
        let cancelled = false;
        drawJokerImage(recap, withName ? name : null).then(blob => {
            if (cancelled) return;
            url = URL.createObjectURL(blob);
            setImage({file: new File([blob], `jokr-recap-${recap.year}.png`, {type: "image/png"}), url});
        }).catch(() => {
            if (!cancelled) setMessage("L'image n'a pas pu être créée. Réessaie dans un instant.");
        });
        return () => {
            cancelled = true;
            if (url) URL.revokeObjectURL(url);
        };
    }, [recap, name, withName]);

    const share = async () => {
        if (!image) return;
        if (canShare(image.file)) {
            try {
                await navigator.share({files: [image.file]});
                return;
            } catch (err) {
                // menu fermé sans partager : rien à signaler ; sinon, on enregistre l'image
                if ((err as Error).name === "AbortError") return;
            }
        }
        const link = document.createElement("a");
        link.href = image.url;
        link.download = image.file.name;
        link.click();
        setMessage("Image enregistrée.");
    };

    const sharing = image !== null && canShare(image.file);
    return (
        <div className="recap-share-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="recap-share" role="dialog" aria-modal="true" aria-labelledby="recap-share-title" ref={dialogRef} tabIndex={-1}>
                <h3 id="recap-share-title">Partager mon Joker</h3>
                <div className="recap-share-preview">{image && <img src={image.url} alt={`Ton Joker du récap ${recap.year}`}/>}</div>
                <label><input type="checkbox" checked={withName} onChange={e => {
                    setImage(null);
                    setWithName(e.target.checked);
                }}/> Afficher mon pseudo</label>
                {message && <p role="status">{message}</p>}
                <button type="button" className="recap-main" disabled={!image} onClick={() => void share()}>
                    {!image ? "Un instant…" : sharing ? <><FaShareAlt aria-hidden/> Partager l'image</> : <><FaDownload aria-hidden/> Enregistrer l'image</>}
                </button>
                <button type="button" className="recap-share-close" onClick={onClose}>Fermer</button>
            </div>
        </div>
    );
}

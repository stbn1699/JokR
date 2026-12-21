import {useState} from "react";

/**
 * Inviter dans un salon : le lien /multijoueur/<code>. Sur téléphone, la feuille de partage du système (Web Share) ;
 * ailleurs (ou si elle est refusée), le lien est copié.
 */

const roomUrl = (code: string) => `${window.location.origin}/multijoueur/${code}`;
const canShare = () => typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;

/** `invite()` partage ou copie le lien ; `copied` reste vrai un instant après une copie. */
export function useInvite(code: string) {
    const [copied, setCopied] = useState(false);
    const copy = () => navigator.clipboard?.writeText(roomUrl(code)).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    }).catch(() => undefined);
    const invite = () => {
        if (!canShare()) return void copy();
        navigator.share({title: "Rejoins ma partie sur JokR", text: `Code du salon : ${code}`, url: roomUrl(code)})
            .catch(err => {
                // partage annulé par le joueur : rien à faire ; refusé par le navigateur : on copie
                if (!(err instanceof DOMException && err.name === "AbortError")) void copy();
            });
    };
    return {invite, copy, copied, share: canShare()};
}

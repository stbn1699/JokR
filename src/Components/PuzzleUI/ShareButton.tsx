import {useEffect, useState} from "react";
import {FaShareAlt} from "react-icons/fa";
import {type Share, shareResult} from "../../Services/share.ts";
import {useAuth} from "../../Context/authContext.ts";

/**
 * Bouton « Partager » d'un résultat (défi du jour ou niveau réussi : popup de victoire, défi déjà réussi).
 * share : message et lien, avec le pseudo du joueur connecté (repris dans l'aperçu du lien).
 * Menu de partage du téléphone, ou message copié sur ordinateur (« Copié ! » quelques secondes).
 */
export default function ShareButton({share, className = "modal-button share-button"}: { share: (player: string | null) => Share; className?: string }) {
    const {username} = useAuth();
    const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

    useEffect(() => {
        if (status === "idle") return;
        const timer = window.setTimeout(() => setStatus("idle"), 2500);
        return () => window.clearTimeout(timer);
    }, [status]);

    const onClick = async () => {
        const result = await shareResult(share(username));
        setStatus(result === "copied" ? "copied" : result === "failed" ? "failed" : "idle");
    };

    return (
        <button type="button" className={`${className} ${status}`} onClick={() => void onClick()}>
            <FaShareAlt aria-hidden/>
            {status === "copied" ? "Copié !" : status === "failed" ? "Impossible de partager" : "Partager"}
        </button>
    );
}

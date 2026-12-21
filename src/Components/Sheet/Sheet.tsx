/**
 * Feuille qui monte du bas de l'écran (téléphone) : la fiche d'un objet ou la liste des rayons de la boutique,
 * le défi à lancer à un·e ami·e (Social).
 * Le contenu défile, le pied (le bouton principal) reste toujours visible. Un appui à côté, la croix ou Échap la ferme.
 * Elle reste dans la page (et pas dans un <dialog>) : les effets de victoire doivent se jouer par-dessus.
 */

import "./Sheet.scss";
import {type ReactNode, useEffect, useRef} from "react";
import {FaTimes} from "react-icons/fa";

type SheetProps = {
    label: string;
    // titre écrit en haut (sans lui, seulement la croix)
    title?: string;
    footer?: ReactNode;
    // classe en plus sur le voile (ex. pour centrer la feuille sur ordinateur)
    className?: string;
    onClose: () => void;
    children: ReactNode;
};

const FOCUSABLE = "a[href], button:not(:disabled)";

export default function Sheet({label, title, footer, className, onClose, children}: SheetProps) {
    const sheet = useRef<HTMLDivElement>(null);
    const close = useRef(onClose);
    useEffect(() => {
        close.current = onClose;
    });

    // clavier : le focus entre dans la feuille, y reste, et revient d'où il vient à la fermeture
    useEffect(() => {
        const before = document.activeElement;
        sheet.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") close.current();
            if (e.key !== "Tab" || !sheet.current) return;
            const items = [...sheet.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
            const edge = e.shiftKey ? items[0] : items.at(-1);
            if (document.activeElement === edge || !sheet.current.contains(document.activeElement)) {
                e.preventDefault();
                (e.shiftKey ? items.at(-1) : items[0])?.focus();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("keydown", onKey);
            if (before instanceof HTMLElement) before.focus({preventScroll: true});
        };
    }, []);

    return (
        <div className={`sheet-veil ${className ?? ""}`} onClick={e => {
            if (e.target === e.currentTarget) onClose();
        }}>
            <div className="sheet" ref={sheet} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
                <div className="sheet-head">
                    {title && <h2>{title}</h2>}
                    <button type="button" className="sheet-close" aria-label="Fermer" onClick={onClose}><FaTimes aria-hidden/></button>
                </div>
                <div className="sheet-body">{children}</div>
                {footer && <div className="sheet-foot">{footer}</div>}
            </div>
        </div>
    );
}

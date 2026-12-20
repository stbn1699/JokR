/**
 * Cadre de la fiche d'un objet : une colonne à droite de la page (ordinateur) ou une feuille qui monte du bas
 * (téléphone, seulement quand un objet est choisi). Les boutons (buy) restent visibles quand la fiche défile.
 */

import type {ReactNode} from "react";
import Sheet from "../Sheet/Sheet.tsx";

export default function ItemDetail({label, crumb, narrow, open, onClose, buy, children}: {
    label: string;
    // rayon et collection de l'objet
    crumb: string;
    narrow: boolean;
    open: boolean;
    onClose: () => void;
    buy: ReactNode;
    children: ReactNode;
}) {
    if (narrow) return open ? <Sheet label={label} title={crumb} footer={buy} onClose={onClose}>{children}</Sheet> : null;
    return (
        <aside className="shop-panel shop-detail" aria-label={label}>
            <div className="shop-detail-body">{children}</div>
            <div className="shop-detail-buy">{buy}</div>
        </aside>
    );
}

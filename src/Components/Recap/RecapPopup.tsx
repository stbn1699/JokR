/**
 * Popup « Ton récap est prêt » sur l'accueil, à la première visite de janvier (voir useRecapAnnouncement.ts).
 * Se ferme avec « Plus tard », Échap ou un clic à côté ; le récap reste en tête des pages de jeux.
 */

import "../SuccessPopup/SuccessPopup.scss";
import "./Recap.scss";
import {useEffect, useRef} from "react";
import {useNavigate} from "react-router-dom";
import {popupQueue} from "../../Services/popupQueue.ts";
import {RECAP_PATH} from "../../Services/recap.service.ts";
import {RECAP_GIFT, RECAP_YEAR} from "../../../backend/src/utils/recap.ts";
import {jokerImage} from "./recapJokers.ts";
import {fr} from "./recapText.ts";

export default function RecapPopup({onClose}: { onClose: () => void }) {
    const navigate = useNavigate();
    const modalRef = useRef<HTMLDivElement>(null);

    // Les autres popups automatiques (XP des défis) attendent sa fermeture
    useEffect(() => {
        popupQueue.setWhatsNewOpen(true);
        return () => popupQueue.setWhatsNewOpen(false);
    }, []);

    useEffect(() => {
        modalRef.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    return (
        <div className="modal-overlay success-overlay" role="dialog" aria-modal="true" aria-labelledby="recap-popup-title"
             onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="modal success-modal recap-popup" ref={modalRef} tabIndex={-1}>
                <img src={jokerImage("curieux")} alt=""/>
                <h2 id="recap-popup-title">Ton récap {RECAP_YEAR} est prêt</h2>
                <p>Ton année sur JokR, une carte à la fois. La dernière, c'est ton Joker, avec {fr(RECAP_GIFT)} crédits.</p>
                <div className="modal-buttons">
                    <button type="button" className="modal-button" onClick={() => {
                        onClose();
                        navigate(RECAP_PATH);
                    }}>Retourner mes cartes</button>
                    <button type="button" className="modal-button secondary" onClick={onClose}>Plus tard</button>
                </div>
            </div>
        </div>
    );
}

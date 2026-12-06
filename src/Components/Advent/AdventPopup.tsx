/**
 * Popup « Le calendrier de l'avent est là ! » sur l'accueil, du 1er au 25 décembre 2026 : elle remplace la popup
 * « Quoi de neuf ? » pendant ce temps (voir useAdventAnnouncement.ts), et ne s'affiche qu'une fois par navigateur.
 * Un bouton ouvre le calendrier. Se ferme avec « Plus tard », Échap ou un clic à côté.
 */

import "../SuccessPopup/SuccessPopup.scss";
import "./AdventPopup.scss";
import {useEffect, useRef} from "react";
import {useNavigate} from "react-router-dom";
import {FaGift} from "react-icons/fa";
import {ADVENT_PATH} from "../../Services/advent.service.ts";
import {ADVENT_ITEMS} from "../../../backend/src/utils/advent.ts";
import {popupQueue} from "../../Services/popupQueue.ts";
import Snowfall from "./Snowfall.tsx";

export default function AdventPopup({onClose}: { onClose: () => void }) {
    const navigate = useNavigate();
    const modalRef = useRef<HTMLDivElement>(null);
    const items = Object.keys(ADVENT_ITEMS).length;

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
        <div className="modal-overlay success-overlay" role="dialog" aria-modal="true" aria-labelledby="advent-popup-title"
             onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="modal success-modal advent-popup" ref={modalRef} tabIndex={-1}>
                <Snowfall className="advent-popup-snow"/>
                <div className="advent-popup-body">
                    <span className="advent-popup-icon" aria-hidden><FaGift/></span>
                    <p className="advent-popup-badge">Événement de Noël</p>
                    <h2 id="advent-popup-title">Hey ! Le calendrier de l'avent est là !</h2>
                    <p>Jusqu'au 24 décembre, ouvre une case chaque jour : des crédits, de l'XP et {items} objets de Noël
                        (fonds du site, effet de victoire) qu'on ne trouve pas dans la boutique.</p>
                    <p className="advent-popup-small">Une case oubliée ? Elle s'ouvre encore jusqu'au 31 décembre.</p>

                    <div className="modal-buttons">
                        <button type="button" className="modal-button" onClick={() => {
                            onClose();
                            navigate(ADVENT_PATH);
                        }}>
                            <FaGift aria-hidden/> Ouvrir le calendrier
                        </button>
                        <button type="button" className="modal-button secondary" onClick={onClose}>Plus tard</button>
                    </div>
                </div>
            </div>
        </div>
    );
}

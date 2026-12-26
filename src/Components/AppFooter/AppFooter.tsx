import "./AppFooter.scss";
import {Link, useLocation} from "react-router-dom";
import {isGameRoute} from "../../Services/routes.ts";
import {useAuth} from "../../Context/authContext.ts";
import {useState} from "react";
import {createPortal} from "react-dom";
import {useSoundEnabled} from "../../Services/sound.ts";
import SoundSettingsDialog from "../SoundSettings/SoundSettingsDialog.tsx";

/**
 * Numéro de version, lien vers les nouveautés, les pages Confidentialité et Crédits et, pour les invités, les paramètres sonores
 * (connecté, ils sont dans le menu du compte) :
 * dans le coin en bas à droite sur ordinateur, en bas de page sur téléphone.
 */
export default function AppFooter() {
    const inGame = isGameRoute(useLocation().pathname);
    const {isLoggedIn} = useAuth();
    const soundOn = useSoundEnabled();
    const [soundOpen, setSoundOpen] = useState(false);
    return (
        <footer className={`app-footer ${inGame ? "in-game" : ""}`}>
            <Link to="/nouveautes" title="Voir les nouveautés">
                v{__APP_VERSION__} · Nouveautés
            </Link>
            <Link to="/confidentialite">Confidentialité</Link>
            <Link to="/credits">Crédits et sources</Link>
            {!isLoggedIn && <button type="button" className="app-footer-sound" aria-haspopup="dialog" onClick={() => setSoundOpen(true)}>
                {soundOn ? "Sons : oui" : "Sons : non"}
            </button>}
            {soundOpen && createPortal(<SoundSettingsDialog onClose={() => setSoundOpen(false)}/>, document.body)}
        </footer>
    );
}

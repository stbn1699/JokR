import {useCallback, useEffect, useState} from "react";
import {FcGoogle} from "react-icons/fc";
import {FaDiscord, FaExternalLinkAlt} from "react-icons/fa";
import {useNavigate} from "react-router-dom";
import {useAuth} from "../../../Context/authContext.ts";
import {deviceLoginService, type DeviceStart, LINK_PATH, linkUrl} from "../../../Services/deviceLogin.service.ts";
import "./DeviceLogin.scss";

/*
 * Connexion avec Google / Discord quand JokR est ouvert dans un lanceur (itch.io, son appli…), où ces deux
 * services refusent de s'ouvrir : le bouton affiche un code à valider dans le vrai navigateur
 * (page /lier, voir LinkDevicePage), puis le jeu se connecte tout seul.
 * Remplace les boutons Google / Discord de AuthCard dans ce cas.
 */

type Props = {
    // Page à rouvrir une fois connecté
    from?: string | undefined;
};

type State =
    | { step: "idle" }
    | { step: "starting" }
    | { step: "waiting"; code: DeviceStart }
    | { step: "expired" }
    | { step: "error"; message: string };

export default function DeviceLoginPanel({from}: Props) {
    const [state, setState] = useState<State>({step: "idle"});
    const {login} = useAuth();
    const navigate = useNavigate();

    const start = useCallback(async () => {
        setState({step: "starting"});
        try {
            // Pas d'ouverture automatique : certains lanceurs ouvriraient la page à la place du jeu,
            // qui perdrait le code. L'adresse et le code restent affichés, le lien est en plus.
            setState({step: "waiting", code: await deviceLoginService.start()});
        } catch (err) {
            setState({step: "error", message: (err as Error).message});
        }
    }, []);

    // Redemande régulièrement si le code a été validé
    const waitingCode = state.step === "waiting" ? state.code : null;
    useEffect(() => {
        if (!waitingCode) return;
        const controller = new AbortController();
        const timer = window.setInterval(() => {
            deviceLoginService.poll(waitingCode.deviceCode, controller.signal).then(result => {
                if (result.status === "logged_in") {
                    window.clearInterval(timer);
                    const {token, userId, userLevel, userXp} = result;
                    login({token, userId, userLevel, userXp});
                    navigate(from ?? "/", {replace: true});
                } else if (result.status === "expired") {
                    window.clearInterval(timer);
                    setState({step: "expired"});
                }
            }).catch(() => undefined); // réseau coupé un instant : on réessaie au prochain tour
        }, waitingCode.interval * 1000);
        return () => {
            window.clearInterval(timer);
            controller.abort();
        };
    }, [waitingCode, login, navigate, from]);

    if (state.step === "waiting") {
        const address = `${window.location.host}${LINK_PATH}`;
        return (
            <div className="device-login" aria-live="polite">
                <p>Dans ton navigateur (sur cet ordinateur ou ton téléphone), va sur <strong>{address}</strong>, connecte-toi, puis entre ce code :</p>
                <div className="device-code">{state.code.userCode}</div>
                <a className="device-open" href={linkUrl(state.code.userCode)} target="_blank" rel="noopener noreferrer">
                    Ouvrir la page dans mon navigateur <FaExternalLinkAlt aria-hidden="true"/>
                </a>
                <p className="device-wait">En attente de la validation…</p>
                <button type="button" className="device-cancel" onClick={() => setState({step: "idle"})}>Annuler</button>
            </div>
        );
    }

    return (
        <div className="auth-providers">
            <button type="button" className="auth-provider device" disabled={state.step === "starting"} onClick={() => void start()}>
                <span className="auth-provider-icon" aria-hidden="true"><FcGoogle/><FaDiscord className="discord-icon"/></span>
                {state.step === "starting" ? "Préparation…" : "Google ou Discord"}
                <FaExternalLinkAlt className="device-external" aria-hidden="true"/>
            </button>
            <p className="device-note">
                {state.step === "expired"
                    ? "Le code a expiré. Clique à nouveau pour en avoir un nouveau."
                    : "Ici, Google et Discord ne peuvent pas s'ouvrir : la connexion se fait dans ton navigateur habituel, avec un code."}
            </p>
            {state.step === "error" && <div className="auth-error" role="alert">{state.message}</div>}
        </div>
    );
}

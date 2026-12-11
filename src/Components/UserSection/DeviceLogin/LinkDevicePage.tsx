import {type FormEvent, useState} from "react";
import {Link, useSearchParams} from "react-router-dom";
import {useAuth} from "../../../Context/authContext.ts";
import {deviceLoginService, LINK_PATH} from "../../../Services/deviceLogin.service.ts";
import "../Login/Login.scss";
import "./DeviceLogin.scss";

/*
 * Page /lier, ouverte dans le vrai navigateur : valide le code affiché par JokR dans un lanceur
 * (connexion par code, voir DeviceLoginPanel). Pas connecté : on passe d'abord par la connexion
 * (Google, Discord ou mot de passe), qui ramène ici avec le code.
 */
export default function LinkDevicePage() {
    const [params] = useSearchParams();
    const {isLoggedIn, username} = useAuth();
    const [code, setCode] = useState(params.get("code") ?? "");
    const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
    const [error, setError] = useState<string | null>(null);
    // Après la connexion, retour ici avec le même code
    const back = `${LINK_PATH}${code ? `?code=${encodeURIComponent(code)}` : ""}`;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        setStatus("sending");
        try {
            await deviceLoginService.approve(code);
            setStatus("done");
        } catch (err) {
            setError((err as Error).message);
            setStatus("idle");
        }
    };

    return (
        <main className="auth">
            <div className="auth-card">
                <header className="auth-header">
                    <h1>Connecter le jeu</h1>
                    <p>JokR ouvert dans un lanceur (itch.io…)</p>
                </header>

                {status === "done" ? (
                    <>
                        <p className="device-done">C'est bon !</p>
                        <p className="device-note">Retourne dans le jeu : il se connecte tout seul dans quelques secondes. Tu peux fermer cette page.</p>
                    </>
                ) : !isLoggedIn ? (
                    <>
                        <p className="device-note">Connecte-toi d'abord, avec Google, Discord ou ton mot de passe. Tu reviendras ensuite ici pour valider le code.</p>
                        <Link to="/login" state={{from: back}} className="auth-submit auth-link-button">Se connecter</Link>
                        <Link to="/register" state={{from: back}} className="auth-submit secondary auth-link-button">Créer un compte</Link>
                    </>
                ) : (
                    <form onSubmit={submit} className="auth-form">
                        <label>
                            <span>Code affiché dans le jeu</span>
                            <input className="device-code-input" value={code} onChange={e => setCode(e.target.value)}
                                   placeholder="ABCD-EFGH" autoComplete="off" autoCapitalize="characters" spellCheck={false}
                                   maxLength={12} required/>
                        </label>
                        <p className="device-warning">
                            Valide seulement si ce code est affiché dans <strong>ton</strong> jeu. Si quelqu'un t'a envoyé ce lien,
                            ne valide pas : il pourrait jouer avec ton compte.
                        </p>
                        {error && <div className="auth-error" role="alert">{error}</div>}
                        <button type="submit" className="auth-submit" disabled={status === "sending" || !code.trim()}>
                            {status === "sending" ? "Validation…" : `Connecter le jeu${username ? ` à ${username}` : ""}`}
                        </button>
                    </form>
                )}
            </div>
        </main>
    );
}

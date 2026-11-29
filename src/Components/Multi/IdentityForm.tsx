import {type FormEvent, useState} from "react";
import {Link, useLocation} from "react-router-dom";
import {savedGuestName} from "../../Services/multi.service.ts";

/**
 * Invité qui crée ou rejoint un salon : son pseudo pour la partie, ou un lien pour se connecter
 * (la page de connexion le ramène ici ensuite).
 */
type IdentityFormProps = {
    title: string;
    submitLabel: string;
    onSubmit: (name: string) => Promise<void>;
    onCancel?: () => void;
};

export default function IdentityForm({title, submitLabel, onSubmit, onCancel}: IdentityFormProps) {
    const {pathname} = useLocation();
    const [name, setName] = useState(savedGuestName);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await onSubmit(name.trim());
        } catch (err) {
            setError(err instanceof Error ? err.message : "Une erreur est survenue.");
            setBusy(false);
        }
    };

    return (
        <form className="multi-identity" onSubmit={submit}>
            <h2>{title}</h2>
            <label>
                <span>Ton pseudo pour la partie</span>
                <input value={name} onChange={e => setName(e.target.value)} maxLength={16} autoFocus
                       placeholder="Pseudo" autoComplete="nickname"/>
            </label>
            {error && <p className="multi-error" role="alert">{error}</p>}
            <div className="multi-actions">
                {onCancel && <button type="button" className="multi-btn" onClick={onCancel}>Annuler</button>}
                <button type="submit" className="multi-btn primary" disabled={busy || name.trim().length < 2}>{submitLabel}</button>
            </div>
            <p className="multi-identity-login">
                Tu as un compte ? <Link to="/login" state={{from: pathname}}>Connecte-toi</Link> pour jouer avec ton pseudo et ton icône.
            </p>
        </form>
    );
}

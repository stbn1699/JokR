/**
 * Codes cadeaux côté joueur (voir backend/src/utils/giftCodes.ts) :
 * - GiftCodeDialog : la fenêtre « Code cadeau » ouverte depuis le menu du compte (on tape le code, Valider)
 * - GiftRewardPopup : la popup qui suit, avec le message personnalisé du code (ou un message par défaut) et la
 *   liste des récompenses ; « Récupérer » envoie les crédits et l'XP vers le header (comme le calendrier de l'avent)
 * - GiftPopupCard : le contenu de cette popup, aussi montré en aperçu dans la console d'administration
 * Le message est assaini et son CSS limité à la popup (voir Services/giftMessage.ts).
 */

import "../SuccessPopup/SuccessPopup.scss";
import "./GiftCode.scss";
import {type FormEvent, type ReactNode, type Ref, useEffect, useMemo, useRef, useState} from "react";
import {FaCoins, FaGift, FaStar, FaSyncAlt, FaTicketAlt} from "react-icons/fa";
import {ApiError} from "../../api/api.ts";
import {useAuth} from "../../Context/authContext.ts";
import {rewardFx} from "../../Services/rewardFx.ts";
import {giftCodeService, type GiftPopupContent, type GiftRedeemed} from "../../Services/giftCode.service.ts";
import {giftMessageHtml, giftScopeClass, scopeGiftCss} from "../../Services/giftMessage.ts";
import type {GrantedGift} from "../../../backend/src/utils/giftCodes.ts";
import ItemName from "../Shop/ItemName.tsx";

const fr = (n: number) => n.toLocaleString("fr-FR");

const DEFAULT_GIFT_TITLE = "Ton cadeau est arrivé !";
const DEFAULT_GIFT_BODY = "Merci de jouer sur JokR ! Voici ce que ce code t'offre\u00a0:";

// Contenu de la popup : étiquette du code, message (personnalisé ou par défaut), récompenses, boutons
export function GiftPopupCard({label, popup, granted, note, xpRef, creditsRef, children}: {
    label: string;
    popup: GiftPopupContent;
    granted: GrantedGift;
    note?: string | null;
    xpRef?: Ref<HTMLSpanElement>;
    creditsRef?: Ref<HTMLSpanElement>;
    children?: ReactNode;
}) {
    const scope = giftScopeClass(popup.id);
    const html = useMemo(() => (popup.body.trim() ? giftMessageHtml(popup.body, popup.format) : ""), [popup.body, popup.format]);
    const css = useMemo(() => scopeGiftCss(popup.css, scope), [popup.css, scope]);
    const items = granted.items;

    return (
        <div className={`modal success-modal gift-popup ${scope}`}>
            {css && <style>{css}</style>}
            <span className="gift-popup-icon" aria-hidden><FaGift/></span>
            <span className="gift-popup-tag">Code cadeau · {label}</span>
            <h2 id="gift-popup-title" className="gift-popup-title">{popup.title.trim() || DEFAULT_GIFT_TITLE}</h2>
            {note && <p className="gift-popup-note">{note}</p>}
            {html
                ? <div className="gift-popup-message" dangerouslySetInnerHTML={{__html: html}}/>
                : <div className="gift-popup-message"><p>{DEFAULT_GIFT_BODY}</p></div>}

            <div className="gift-popup-rewards">
                {granted.credits > 0 && <span ref={creditsRef} className="gift-popup-line credits"><FaCoins aria-hidden/> +{fr(granted.credits)} crédits</span>}
                {granted.xp > 0 && <span ref={xpRef} className="gift-popup-line xp"><FaStar aria-hidden/> +{fr(granted.xp)} XP</span>}
                {granted.spins > 0 && <span className="gift-popup-line spins"><FaSyncAlt aria-hidden/> +{granted.spins} tour{granted.spins > 1 ? "s" : ""} de roue</span>}
                {granted.tickets > 0 && <span className="gift-popup-line tickets"><FaTicketAlt aria-hidden/> +{granted.tickets} ticket{granted.tickets > 1 ? "s" : ""} de loterie</span>}
                {items.length > 0 && <ul className="gift-popup-items">
                    {items.map(id => <li key={id}><ItemName id={id}/></li>)}
                </ul>}
            </div>
            {children}
        </div>
    );
}

// Popup après validation d'un code
export function GiftRewardPopup({redeemed, adminMode, onClose}: { redeemed: GiftRedeemed; adminMode: boolean; onClose: () => void }) {
    const {granted} = redeemed;
    const xpRef = useRef<HTMLSpanElement>(null);
    const creditsRef = useRef<HTMLSpanElement>(null);
    const collectedRef = useRef(false);

    const collect = () => {
        if (!collectedRef.current) {
            collectedRef.current = true;
            if (!adminMode) rewardFx.fly(granted.xp > 0 ? xpRef.current : null, granted.credits > 0 ? creditsRef.current : null);
        }
        onClose();
    };

    // fermée autrement (changement de page…) : le header reprend ses vraies valeurs
    useEffect(() => () => {
        if (!collectedRef.current) rewardFx.release();
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") collect();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const hasGain = granted.credits > 0 || granted.xp > 0 || granted.spins > 0 || granted.tickets > 0 || granted.items.length > 0;
    return (
        <div className="modal-overlay success-overlay" role="dialog" aria-modal="true" aria-labelledby="gift-popup-title"
             onClick={e => {
                 if (e.target === e.currentTarget) collect();
             }}>
            <GiftPopupCard label={redeemed.label} popup={redeemed.popup} granted={granted} xpRef={xpRef} creditsRef={creditsRef}
                           note={adminMode ? "Mode admin : rien n'est donné ni enregistré." : null}>
                <div className="modal-buttons">
                    <button type="button" className="modal-button" onClick={collect} autoFocus>{hasGain ? "Récupérer" : "Fermer"}</button>
                </div>
            </GiftPopupCard>
        </div>
    );
}

// Fenêtre « Code cadeau » : on tape le code, puis la popup du cadeau la remplace
export default function GiftCodeDialog({onClose}: { onClose: () => void }) {
    const auth = useAuth();
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [redeemed, setRedeemed] = useState<GiftRedeemed | null>(null);

    useEffect(() => {
        if (redeemed) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [redeemed, onClose]);

    async function submit(e: FormEvent) {
        e.preventDefault();
        if (busy || !code.trim()) return;
        setBusy(true);
        setError(null);
        // le header garde l'ancien solde jusqu'à « Récupérer »
        if (!auth.adminMode) rewardFx.hold({level: auth.level, xp: auth.xp, credits: auth.credits});
        try {
            const result = await giftCodeService.redeem(code);
            if (!auth.adminMode) void auth.refresh();
            setRedeemed(result);
        } catch (err) {
            rewardFx.release();
            setError(err instanceof ApiError ? err.message : "Le code n'a pas pu être vérifié, réessaie.");
        } finally {
            setBusy(false);
        }
    }

    if (redeemed) return <GiftRewardPopup redeemed={redeemed} adminMode={auth.adminMode} onClose={onClose}/>;

    return (
        <div className="modal-overlay success-overlay" role="dialog" aria-modal="true" aria-labelledby="gift-code-title"
             onClick={e => e.target === e.currentTarget && onClose()}>
            <form className="modal success-modal gift-code-dialog" onSubmit={e => void submit(e)}>
                <span className="gift-popup-icon" aria-hidden><FaGift/></span>
                <h2 id="gift-code-title">Code cadeau</h2>
                <p>Tu as reçu un code ? Tape-le ici pour débloquer ton cadeau.</p>
                <input type="text" value={code} onChange={e => setCode(e.target.value)} placeholder="A1B2-C3D4"
                       aria-label="Code cadeau" autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false}
                       maxLength={40} aria-invalid={!!error} aria-describedby={error ? "gift-code-error" : undefined}/>
                {error && <p id="gift-code-error" className="gift-code-error" role="alert">{error}</p>}
                <div className="modal-buttons">
                    <button type="submit" className="modal-button" disabled={busy || !code.trim()}>{busy ? "Vérification…" : "Valider"}</button>
                    <button type="button" className="modal-button secondary" onClick={onClose}>Annuler</button>
                </div>
            </form>
        </div>
    );
}

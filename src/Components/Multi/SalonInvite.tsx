import {FaCheck, FaLink, FaShareAlt} from "react-icons/fa";
import {useInvite} from "./useInvite.ts";

/** Le code du salon en grandes lettres, et le bouton pour inviter (partager ou copier le lien). */
export function InviteCard({code}: { code: string }) {
    const {invite, copied, share} = useInvite(code);
    return (
        <div className="salon-invite">
            <div>
                <small>Code du salon</small>
                <strong className="salon-code" aria-label={`Code ${code.split("").join(" ")}`}>
                    {code.split("").map((c, i) => <span key={i}>{c}</span>)}
                </strong>
            </div>
            <button type="button" className="salon-btn" onClick={invite}>
                {copied ? <FaCheck aria-hidden/> : share ? <FaShareAlt aria-hidden/> : <FaLink aria-hidden/>}
                {copied ? "Lien copié" : share ? "Inviter" : "Copier le lien"}
            </button>
        </div>
    );
}

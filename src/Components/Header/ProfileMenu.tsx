/**
 * Menu de la photo de profil (header) : tout ce qui n'est pas un jeu, rangé derrière l'icône du joueur.
 * - Niveau et XP (le header ne les montre plus sur téléphone)
 * - Mon récap de l'année (en janvier ; un point sur la photo tant que son cadeau attend)
 * - Mon profil, Succès, Personnaliser (page /personnaliser : fond, bille, jetons, effet de victoire), Nouveautés, Un bug ? Une idée ?
 * - Paramètres sonores : ouvre la fenêtre des sons (activés, interface, jeux, volumes ; voir Components/SoundSettings)
 * - Code cadeau : ouvre la fenêtre où taper un code cadeau ou promo (voir Components/GiftCode)
 * - Administrateurs : mode admin (Stats a son icône dans le header)
 * - Téléphone (mobileLinks) : le Calendrier de l'avent d'abord (pendant l'événement ; un point sur la photo tant
 *   qu'une case attend), puis quatre tuiles (Boutique, Classements, Succès, Personnaliser), et Administration
 * Se ferme au clic dehors, avec Échap, et en choisissant une entrée.
 */

import {useEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {Link, useLocation} from "react-router-dom";
import {FaChartBar, FaCommentDots, FaGift, FaMedal, FaPalette, FaRegCalendarAlt, FaRegNewspaper, FaShoppingBag, FaTrophy, FaUser, FaUserShield, FaVolumeMute, FaVolumeUp, FaRegClone} from "react-icons/fa";
import {useSoundEnabled} from "../../Services/sound.ts";
import SoundSettingsDialog from "../SoundSettings/SoundSettingsDialog.tsx";
import {RECAP_PATH, useRecapStatus} from "../../Services/recap.service.ts";
import {ADVENT_PATH} from "../../Services/advent.service.ts";
import Avatar from "../Avatar/Avatar.tsx";
import {useAuth} from "../../Context/authContext.ts";
import {api} from "../../api/api.ts";
import GiftCodeDialog from "../GiftCode/GiftCodePopup.tsx";

type ProfileMenuProps = {
    level: number;
    xp: number;
    xpNextLevel: number;
    // téléphone : liens qui n'ont plus d'icône dans le header (calendrier de l'avent : montré, et case à ouvrir)
    mobileLinks?: { advent: { shown: boolean; pending: boolean } };
};

export default function ProfileMenu({level, xp, xpNextLevel, mobileLinks}: ProfileMenuProps) {
    const auth = useAuth();
    const recap = useRecapStatus();
    const recapShown = recap !== null && recap.eligible && (recap.inMenu || recap.preview);
    // un point tant que le cadeau du récap attend
    const recapPending = recapShown && recap.open && !recap.gift.claimed && !auth.adminMode;
    const {pathname, search} = useLocation();
    const [open, setOpen] = useState(false);
    const [switching, setSwitching] = useState(false);
    const [giftOpen, setGiftOpen] = useState(false);
    const soundOn = useSoundEnabled();
    const [soundOpen, setSoundOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onClick = (e: MouseEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", onClick);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onClick);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    // Mode admin : le serveur le note, puis la page se recharge (crédits, cosmétiques et mises repartent de zéro)
    async function toggleAdminMode() {
        setSwitching(true);
        try {
            await api("/users/me/admin-mode", {method: "PUT", headers: {"Content-Type": "application/json"}, body: JSON.stringify({on: !auth.adminMode})});
            window.location.reload();
        } catch {
            setSwitching(false);
        }
    }

    const close = () => setOpen(false);

    // en tuiles sur téléphone, dans la liste sur ordinateur
    const achievements = <Link to="/succes" role="menuitem" onClick={close}><FaMedal aria-hidden/> Succès</Link>;
    const customize = <Link to="/personnaliser" role="menuitem" onClick={close}><FaPalette aria-hidden/> Personnaliser</Link>;

    return (
        <div className="profile-menu" ref={rootRef}>
            <button type="button" className="header-avatar" aria-haspopup="menu" aria-expanded={open}
                    title="Mon compte" onClick={() => setOpen(o => !o)}>
                <Avatar seed={auth.avatar} fallback={auth.username ?? auth.userId ?? undefined} size={2.5}
                        level={level} title="Mon compte"/>
                {mobileLinks?.advent.pending ? <span className="header-icon-dot" aria-label="(une case du calendrier à ouvrir)"/>
                    : recapPending && <span className="header-icon-dot" aria-label="(ton récap t'attend)"/>}
            </button>

            {open && (
                <div className="profile-menu-panel" role="menu" aria-label="Mon compte">
                    <div className="profile-menu-head">
                        <strong>{auth.username}</strong>
                        <span>Niveau {level} · {xp} / {xpNextLevel} XP</span>
                        <span className="profile-menu-xp" aria-hidden>
                            <span style={{width: `${Math.min(100, xp / xpNextLevel * 100)}%`}}/>
                        </span>
                    </div>

                    {recapShown && (
                        <Link to={RECAP_PATH} role="menuitem" onClick={close} className="profile-menu-advent">
                            <FaRegClone aria-hidden/>
                            <span>Mon récap {recap.year}{recapPending && <small>Un cadeau t'attend</small>}</span>
                            {recapPending && <span className="profile-menu-dot" aria-hidden/>}
                        </Link>
                    )}
                    {mobileLinks?.advent.shown && (
                        <Link to={ADVENT_PATH} role="menuitem" onClick={close} className="profile-menu-advent">
                            <FaRegCalendarAlt aria-hidden/>
                            <span>Calendrier de l'avent{mobileLinks.advent.pending && <small>Une case t'attend</small>}</span>
                            {mobileLinks.advent.pending && <span className="profile-menu-dot" aria-hidden/>}
                        </Link>
                    )}
                    {mobileLinks && (
                        <div className="profile-menu-tiles" role="none">
                            <Link to="/boutique" role="menuitem" onClick={close}><FaShoppingBag aria-hidden/> Boutique</Link>
                            <Link to="/classements" role="menuitem" onClick={close}><FaTrophy aria-hidden/> Classements</Link>
                            {achievements}
                            {customize}
                        </div>
                    )}
                    <Link to="/profile" role="menuitem" onClick={close}><FaUser aria-hidden/> Mon profil</Link>
                    {!mobileLinks && achievements}
                    {!mobileLinks && customize}
                    <Link to="/nouveautes" role="menuitem" onClick={close}><FaRegNewspaper aria-hidden/> Nouveautés</Link>
                    <Link to="/retour" state={{from: pathname + search}} role="menuitem" onClick={close}>
                        <FaCommentDots aria-hidden/> Un bug ? Une idée ?
                    </Link>
                    <button type="button" role="menuitem" onClick={() => {
                        close();
                        setGiftOpen(true);
                    }}><FaGift aria-hidden/> Code cadeau</button>
                    <button type="button" role="menuitem" onClick={() => {
                        close();
                        setSoundOpen(true);
                    }}>
                        {soundOn ? <FaVolumeUp aria-hidden/> : <FaVolumeMute aria-hidden/>} Paramètres sonores
                    </button>

                    {auth.isAdmin && (
                        <>
                            <hr/>
                            {mobileLinks && <Link to="/admin" role="menuitem" onClick={close}><FaChartBar aria-hidden/> Administration</Link>}
                            <button type="button" role="menuitemcheckbox" aria-checked={auth.adminMode} disabled={switching}
                                    className={`profile-menu-admin ${auth.adminMode ? "on" : ""}`} onClick={() => void toggleAdminMode()}>
                                <FaUserShield aria-hidden/> {auth.adminMode ? "Quitter le mode admin" : "Mode admin"}
                            </button>
                        </>
                    )}
                </div>
            )}

            {giftOpen && createPortal(<GiftCodeDialog onClose={() => setGiftOpen(false)}/>, document.body)}
            {soundOpen && createPortal(<SoundSettingsDialog onClose={() => setSoundOpen(false)}/>, document.body)}
        </div>
    );
}

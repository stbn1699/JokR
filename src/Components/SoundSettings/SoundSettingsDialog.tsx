/**
 * Fenêtre « Paramètres sonores » (menu du compte, et bouton Sons du pied de page pour les invités) :
 * sons activés ou non, volume général, sons de l'interface et sons des jeux (chacun activé ou non, avec son volume).
 * Chaque réglage s'applique tout de suite ; bouger un curseur fait entendre le nouveau volume.
 */

import "../SuccessPopup/SuccessPopup.scss";
import "./SoundSettings.scss";
import {type ReactNode, useEffect, useId} from "react";
import {FaVolumeMute, FaVolumeUp} from "react-icons/fa";
import {setSoundSettings, sound, type SoundSettings, useSoundSettings} from "../../Services/sound.ts";

type Key = "volume" | "uiVolume" | "gameVolume";

// Son d'essai joué en bougeant un curseur
const PREVIEW: Record<Key, (value: number) => void> = {
    volume: () => sound.play("notify"),
    uiVolume: () => sound.play("click"),
    gameVolume: value => sound.game("select", Math.round(value * 7)),
};

function Slider({label, value, disabled, onChange}: { label: string; value: number; disabled: boolean; onChange: (v: number) => void }) {
    const id = useId();
    return (
        <div className={`sound-slider ${disabled ? "disabled" : ""}`}>
            <label htmlFor={id}>{label}</label>
            <input id={id} type="range" min={0} max={100} step={1} value={Math.round(value * 100)} disabled={disabled}
                   data-sound="off" onChange={e => onChange(Number(e.target.value) / 100)}/>
            <output htmlFor={id}>{Math.round(value * 100)} %</output>
        </div>
    );
}

function Toggle({label, hint, checked, disabled, onChange, children}: {
    label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void; children?: ReactNode;
}) {
    return (
        <div className={`sound-group ${disabled ? "disabled" : ""}`}>
            <label className="sound-toggle">
                <span>
                    <strong>{label}</strong>
                    {hint && <small>{hint}</small>}
                </span>
                <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)}/>
            </label>
            {children}
        </div>
    );
}

export default function SoundSettingsDialog({onClose}: { onClose: () => void }) {
    const s = useSoundSettings();

    // Échap ferme la fenêtre
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const set = (patch: Partial<SoundSettings>) => setSoundSettings(patch);
    const setVolume = (key: Key, value: number) => {
        set({[key]: value});
        PREVIEW[key](value);
    };

    return (
        <div className="modal-overlay success-overlay" role="dialog" aria-modal="true" aria-labelledby="sound-settings-title"
             onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="modal success-modal sound-settings">
                <span className="sound-settings-icon" aria-hidden>{s.enabled ? <FaVolumeUp/> : <FaVolumeMute/>}</span>
                <h2 id="sound-settings-title">Paramètres sonores</h2>

                <Toggle label="Sons" hint="Tous les sons de JokR" checked={s.enabled} onChange={on => {
                    set({enabled: on});
                    if (on) sound.play("toggleOn");
                }}>
                    <Slider label="Volume général" value={s.volume} disabled={!s.enabled} onChange={v => setVolume("volume", v)}/>
                </Toggle>

                <Toggle label="Sons de l'interface" hint="Clics, cases à cocher, curseurs, fenêtres" checked={s.ui} disabled={!s.enabled}
                        onChange={on => set({ui: on})}>
                    <Slider label="Volume" value={s.uiVolume} disabled={!s.enabled || !s.ui} onChange={v => setVolume("uiVolume", v)}/>
                </Toggle>

                <Toggle label="Sons des jeux" hint="Coups, victoires, gains, succès, notifications" checked={s.game} disabled={!s.enabled}
                        onChange={on => set({game: on})}>
                    <Slider label="Volume" value={s.gameVolume} disabled={!s.enabled || !s.game} onChange={v => setVolume("gameVolume", v)}/>
                </Toggle>

                <button type="button" className="modal-button" onClick={onClose}>Fermer</button>
            </div>
        </div>
    );
}

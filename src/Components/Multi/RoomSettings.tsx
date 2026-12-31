import {useState} from "react";
import {FaUndo} from "react-icons/fa";
import {
    activePreset, applyPreset, changedSettings, cleanSettings, settingDefs, settingPresets, type Settings, settingShown,
} from "../../../backend/src/utils/gameSettings.ts";
import {multiService, type RoomView} from "../../Services/multi.service.ts";
import Sheet from "../Sheet/Sheet.tsx";
import {multiGameName} from "./multiGames.ts";

/**
 * Réglages du jeu choisi (liste et sens : backend/src/utils/gameSettings.ts), dans le salon d'attente.
 * - RoomSettingsSummary : ce qui change par rapport aux règles classiques, montré à tout le salon.
 * - RoomSettingsSheet : les préréglages en haut (plusieurs réglages d'un coup), puis tous les réglages. Le chef choisit (envoyé tout de suite, les autres le voient) ; les autres lisent.
 */

export function RoomSettingsSummary({room}: { room: RoomView }) {
    // poker : la mise et la cave se voient toujours, même sans rien changer
    const changes = room.game === "poker" ? settingDefs("poker").map(d => {
        const option = d.options.find(o => o.value === room.settings[d.key]);
        return {key: d.key, label: d.label, value: option?.label ?? "", hint: option?.hint ?? null};
    }) : changedSettings(room.game, room.settings);
    const preset = activePreset(room.game, room.settings);
    return (
        <ul className="salon-changes" aria-label="Réglages">
            {preset && <li className="preset" title={preset.hint}>{preset.label}</li>}
            {changes.length === 0 ? <li className="classic">Règles classiques</li>
                : changes.map(c => <li key={c.key} title={c.hint ?? undefined}><small>{c.label}</small> {c.value}</li>)}
        </ul>
    );
}

export function RoomSettingsSheet({room, onClose}: { room: RoomView; onClose: () => void }) {
    const isHost = room.you === room.hostId;
    // choix du chef, affichés sans attendre la réponse du serveur
    const [draft, setDraft] = useState<Settings | null>(null);
    const [error, setError] = useState<string | null>(null);
    const settings = isHost && draft ? draft : room.settings;

    const presets = settingPresets(room.game);
    const active = activePreset(room.game, settings);

    const save = (next: Settings) => {
        const clean = cleanSettings(room.game, next);
        setDraft(clean);
        setError(null);
        multiService.configure(room.code, clean).catch(err => {
            setDraft(null);
            setError(err instanceof Error ? err.message : "Une erreur est survenue.");
        });
    };

    const footer = isHost ? (
        <div className="salon-settings-foot">
            <button type="button" className="salon-btn" disabled={changedSettings(room.game, settings).length === 0} onClick={() => save({})}>
                <FaUndo aria-hidden/> Règles classiques
            </button>
            <button type="button" className="salon-btn primary" onClick={onClose}>C'est bon</button>
        </div>
    ) : undefined;

    return (
        <Sheet label={`Réglages : ${multiGameName(room.game)}`} title={`Réglages · ${multiGameName(room.game)}`} className="salon-settings-veil"
               footer={footer} onClose={onClose}>
            {!isHost && <p className="salon-hint">Le chef du salon choisit les réglages.</p>}
            {error && <p className="multi-error" role="alert">{error}</p>}
            {presets.length > 0 && (
                <div className="salon-setting main" role="group" aria-label="Préréglages">
                    <h3>Préréglages</h3>
                    <div className="salon-options">
                        {presets.map(p => (
                            <button key={p.key} type="button" aria-pressed={p === active} className={p === active ? "on" : ""} title={p.hint}
                                    disabled={!isHost} onClick={() => p !== active && save(applyPreset(room.game, p, settings))}>{p.label}</button>
                        ))}
                    </div>
                    <p>{active?.hint ?? "Plusieurs réglages d'un coup, à ajuster ensuite si tu veux"}</p>
                </div>
            )}
            {settingDefs(room.game).filter(def => settingShown(def, settings)).map(def => {
                const current = def.options.find(o => o.value === settings[def.key]);
                return (
                    <div key={def.key} className={`salon-setting ${def.key === "variant" ? "main" : ""}`} role="radiogroup" aria-label={def.label}>
                        <h3>{def.label}</h3>
                        <div className="salon-options">
                            {def.options.map(o => (
                                <button key={o.value} type="button" role="radio" aria-checked={o === current} className={o === current ? "on" : ""}
                                        disabled={!isHost} onClick={() => o !== current && save({...settings, [def.key]: o.value})}>{o.label}</button>
                            ))}
                        </div>
                        {current?.hint && <p>{current.hint}</p>}
                    </div>
                );
            })}
        </Sheet>
    );
}

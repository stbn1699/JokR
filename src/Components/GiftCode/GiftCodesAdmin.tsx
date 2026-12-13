/**
 * Page « Boutique › Codes cadeaux » de la console d'administration (voir backend/src/utils/giftCodes.ts) :
 * - la liste des codes : utilisations (sur le maximum), date limite, état, récompenses
 * - « Nouveau code » ou un clic sur un code : le formulaire, avec l'aperçu de la popup à côté
 *   - le code se choisit à la création (à la main, ou tiré au hasard au format A1B2-C3D4) et ne change plus
 *   - tout le reste se modifie : note, nombre d'utilisateurs, date limite, actif ou non, récompenses, popup
 *     (titre, corps en Markdown ou en HTML, CSS limité à la popup)
 * - pour un code existant : qui l'a utilisé, quand, et ce qu'il a reçu
 */

import "../SuccessPopup/SuccessPopup.scss";
import "./GiftCode.scss";
import "./GiftCodesAdmin.scss";
import {type FormEvent, useCallback, useEffect, useState} from "react";
import {Link} from "react-router-dom";
import {FaCopy, FaPlus, FaTimes, FaTrash} from "react-icons/fa";
import {ApiError} from "../../api/api.ts";
import AdminPage from "../Admin/AdminPage.tsx";
import Loader from "../Loader/Loader.tsx";
import ItemName from "../Shop/ItemName.tsx";
import {GiftPopupCard} from "./GiftCodePopup.tsx";
import {giftCodeService, type GiftCodeAdmin, type GiftCodeUse} from "../../Services/giftCode.service.ts";
import {playerPath} from "../../Services/player.service.ts";
import {
    GIFT_BODY_MAX, GIFT_CSS_MAX, GIFT_ITEM_FALLBACK, GIFT_NOTE_MAX, GIFT_TITLE_MAX, type GiftRewards, type GiftSettings, type GrantedGift,
    normalizeGiftCode,
} from "../../../backend/src/utils/giftCodes.ts";

const fr = (n: number) => n.toLocaleString("fr-FR");
const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", {day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"});

// ISO → valeur d'un <input type="datetime-local"> (heure locale), et inversement
const toLocalInput = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

// Résumé des récompenses, en une ligne
function rewardsSummary(r: GiftRewards | GrantedGift): string {
    const parts = [
        r.credits ? `${fr(r.credits)} crédits` : "",
        r.xp ? `${fr(r.xp)} XP` : "",
        r.spins ? `${r.spins} tour${r.spins > 1 ? "s" : ""} de roue` : "",
        r.tickets ? `${r.tickets} ticket${r.tickets > 1 ? "s" : ""}` : "",
        r.items?.length ? `${r.items.length} objet${r.items.length > 1 ? "s" : ""}` : "",
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : "Rien";
}

// État d'un code dans la liste
function codeState(c: GiftCodeAdmin): { label: string; tone: "on" | "off" | "warn" } {
    if (!c.active) return {label: "Désactivé", tone: "off"};
    if (c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now()) return {label: "Expiré", tone: "warn"};
    if (c.maxUses !== null && c.uses >= c.maxUses) return {label: "Épuisé", tone: "warn"};
    return {label: "Actif", tone: "on"};
}

// Formulaire : les nombres restent du texte tant qu'on tape
type Form = {
    mode: "random" | "custom";
    code: string;
    note: string;
    maxUses: string;
    expiresAt: string;
    active: boolean;
    credits: string;
    xp: string;
    spins: string;
    tickets: string;
    items: string[];
    popupTitle: string;
    popupBody: string;
    popupFormat: "markdown" | "html";
    popupCss: string;
};

const EMPTY_FORM: Form = {
    mode: "random", code: "", note: "", maxUses: "", expiresAt: "", active: true, credits: "", xp: "", spins: "", tickets: "",
    items: [], popupTitle: "", popupBody: "", popupFormat: "markdown", popupCss: "",
};

const formOf = (c: GiftCodeAdmin): Form => ({
    mode: "custom", code: c.label, note: c.note, maxUses: c.maxUses?.toString() ?? "", expiresAt: toLocalInput(c.expiresAt),
    active: c.active, credits: c.rewards.credits?.toString() ?? "", xp: c.rewards.xp?.toString() ?? "",
    spins: c.rewards.spins?.toString() ?? "", tickets: c.rewards.tickets?.toString() ?? "", items: c.rewards.items ?? [],
    popupTitle: c.popupTitle, popupBody: c.popupBody, popupFormat: c.popupFormat, popupCss: c.popupCss,
});

const num = (s: string) => (s.trim() === "" ? undefined : Number(s));

const settingsOf = (f: Form): GiftSettings => ({
    note: f.note, maxUses: num(f.maxUses) ?? null, expiresAt: fromLocalInput(f.expiresAt), active: f.active,
    rewards: {credits: num(f.credits), xp: num(f.xp), spins: num(f.spins), tickets: num(f.tickets), items: f.items},
    popupTitle: f.popupTitle, popupBody: f.popupBody, popupFormat: f.popupFormat, popupCss: f.popupCss,
});

const EXAMPLE_CSS = `/* :scope désigne la popup elle-même */
:scope { background: linear-gradient(160deg, #7f1d1d, #14532d); }
h2 { color: #fde68a; }
.gift-popup-message { font-style: italic; }`;

export default function GiftCodesAdmin() {
    const [codes, setCodes] = useState<GiftCodeAdmin[] | null>(null);
    const [items, setItems] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    // code ouvert dans le formulaire ("new" : nouveau code)
    const [selected, setSelected] = useState<number | "new" | null>(null);

    const load = useCallback((signal?: AbortSignal) => giftCodeService.list(signal)
        .then(list => {
            setCodes(list);
            setError(null);
        })
        .catch(err => {
            if (!signal?.aborted) setError(err instanceof ApiError ? err.message : "Impossible de charger les codes.");
        }), []);

    // bouton Actualiser
    const refresh = () => {
        setLoading(true);
        void load().finally(() => setLoading(false));
    };

    useEffect(() => {
        const controller = new AbortController();
        void load(controller.signal);
        giftCodeService.items(controller.signal).then(setItems).catch(() => undefined);
        return () => controller.abort();
    }, [load]);

    const current = typeof selected === "number" ? codes?.find(c => c.id === selected) ?? null : null;
    const totalUses = codes?.reduce((n, c) => n + c.uses, 0) ?? 0;

    return (
        <AdminPage group="Boutique" title="Codes cadeaux" onRefresh={refresh} refreshing={loading}
                   description="Codes à offrir (famille, amis) ou codes promo : récompenses, limites et popup personnalisée. Les joueurs les tapent dans le menu de leur compte, « Code cadeau »."
                   meta={codes && `${codes.length} code${codes.length > 1 ? "s" : ""} · ${fr(totalUses)} utilisation${totalUses > 1 ? "s" : ""}`}
                   actions={<button type="button" onClick={() => setSelected("new")}><FaPlus aria-hidden/> Nouveau code</button>}>
            {error && <p className="stats-status stats-error" role="alert">{error}</p>}
            {!codes && !error && <Loader label="Chargement des codes…"/>}

            {selected !== null && (selected === "new" || current) && (
                <GiftCodeEditor key={selected} code={current} items={items}
                                onSaved={saved => {
                                    setCodes(list => [saved, ...(list ?? []).filter(c => c.id !== saved.id)]
                                        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id));
                                    setSelected(saved.id);
                                }}
                                onDeleted={id => {
                                    setCodes(list => (list ?? []).filter(c => c.id !== id));
                                    setSelected(null);
                                }}
                                onClose={() => setSelected(null)}/>
            )}

            {codes && codes.length === 0 && <p className="admin-empty">Aucun code pour l'instant : « Nouveau code » pour en créer un.</p>}
            {codes && codes.length > 0 && (
                <section className="stats-section">
                    <div className="stats-table-wrap">
                        <table className="stats-table gift-admin-table">
                            <thead>
                            <tr>
                                <th>Code</th><th className="text">Note</th><th>Utilisations</th><th>Date limite</th>
                                <th className="text">État</th><th className="text">Récompenses</th>
                            </tr>
                            </thead>
                            <tbody>
                            {codes.map(c => {
                                const state = codeState(c);
                                return (
                                    <tr key={c.id} className={c.id === selected ? "selected" : ""} onClick={() => setSelected(c.id)}>
                                        <td><button type="button" className="gift-admin-code">{c.label}</button></td>
                                        <td className="text gift-admin-note">{c.note || <small>–</small>}</td>
                                        <td>{fr(c.uses)}{c.maxUses !== null ? ` / ${fr(c.maxUses)}` : <small> / ∞</small>}</td>
                                        <td>{c.expiresAt ? when(c.expiresAt) : <small>Illimitée</small>}</td>
                                        <td className="text"><span className={`gift-admin-state ${state.tone}`}>{state.label}</span></td>
                                        <td className="text">{rewardsSummary(c.rewards)}</td>
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
        </AdminPage>
    );
}

function GiftCodeEditor({code, items, onSaved, onDeleted, onClose}: {
    code: GiftCodeAdmin | null;
    items: string[];
    onSaved: (code: GiftCodeAdmin) => void;
    onDeleted: (id: number) => void;
    onClose: () => void;
}) {
    const [form, setForm] = useState<Form>(() => (code ? formOf(code) : EMPTY_FORM));
    const [itemInput, setItemInput] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const [uses, setUses] = useState<GiftCodeUse[] | null>(null);
    const [copied, setCopied] = useState(false);

    const set = <K extends keyof Form>(key: K, value: Form[K]) => {
        setForm(f => ({...f, [key]: value}));
        setSaved(false);
    };

    // utilisations du code (rechargées après chaque enregistrement : le compteur a pu bouger)
    useEffect(() => {
        if (!code) return;
        const controller = new AbortController();
        giftCodeService.uses(code.id, controller.signal).then(setUses).catch(() => undefined);
        return () => controller.abort();
    }, [code]);

    const settings = settingsOf(form);
    // aperçu : ce que verrait un joueur qui n'a encore aucun des objets
    const preview: GrantedGift = {
        credits: settings.rewards.credits || 0, xp: settings.rewards.xp || 0, spins: settings.rewards.spins || 0,
        tickets: settings.rewards.tickets || 0, items: settings.rewards.items ?? [],
    };
    const customCode = form.mode === "custom" && !code;
    const codeProblem = customCode && form.code.trim() && !normalizeGiftCode(form.code) ? "3 à 24 lettres et chiffres (espaces et tirets ignorés)" : null;

    function addItem() {
        const id = itemInput.trim();
        if (!id || form.items.includes(id)) return;
        set("items", [...form.items, id]);
        setItemInput("");
    }

    async function submit(e: FormEvent) {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            const result = code ? await giftCodeService.update(code.id, settings)
                : await giftCodeService.create(settings, form.mode === "custom" ? form.code : null);
            setSaved(true);
            onSaved(result);
        } catch (err) {
            setError(err instanceof ApiError ? err.message : "Impossible d'enregistrer, réessaie.");
        } finally {
            setBusy(false);
        }
    }

    async function remove() {
        if (!code || !window.confirm(`Supprimer le code ${code.label} ? Il n'a jamais servi.`)) return;
        try {
            await giftCodeService.remove(code.id);
            onDeleted(code.id);
        } catch (err) {
            setError(err instanceof ApiError ? err.message : "Impossible de supprimer ce code.");
        }
    }

    async function copy() {
        if (!code) return;
        await navigator.clipboard?.writeText(code.label).catch(() => undefined);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
    }

    return (
        <section className="stats-section gift-admin-editor">
            <div className="gift-admin-editor-head">
                <h2>{code ? <>Code <span className="gift-admin-code big">{code.label}</span></> : "Nouveau code"}</h2>
                {code && <button type="button" onClick={() => void copy()}><FaCopy aria-hidden/> {copied ? "Copié !" : "Copier"}</button>}
                <button type="button" className="gift-admin-close" onClick={onClose} aria-label="Fermer"><FaTimes/></button>
            </div>

            <div className="gift-admin-columns">
                <form className="gift-admin-form" onSubmit={e => void submit(e)}>
                    {!code && (
                        <fieldset>
                            <legend>Code</legend>
                            <div className="admin-segmented" role="radiogroup" aria-label="Sorte de code">
                                <button type="button" role="radio" aria-checked={form.mode === "random"} className={form.mode === "random" ? "active" : ""}
                                        onClick={() => set("mode", "random")}>Au hasard (A1B2-C3D4)</button>
                                <button type="button" role="radio" aria-checked={form.mode === "custom"} className={form.mode === "custom" ? "active" : ""}
                                        onClick={() => set("mode", "custom")}>Choisi à la main</button>
                            </div>
                            {form.mode === "custom" && <label>
                                <span>Code (ne pourra plus changer)</span>
                                <input type="text" value={form.code} onChange={e => set("code", e.target.value)} placeholder="AMIXEM25" maxLength={40}
                                       className="gift-admin-code-input" required spellCheck={false}/>
                                {codeProblem && <small className="gift-admin-error">{codeProblem}</small>}
                            </label>}
                        </fieldset>
                    )}

                    <fieldset>
                        <legend>Réglages</legend>
                        <label>
                            <span>Note (pour toi seulement)</span>
                            <input type="text" value={form.note} onChange={e => set("note", e.target.value)} maxLength={GIFT_NOTE_MAX}
                                   placeholder="Noël — Mamie"/>
                        </label>
                        <div className="gift-admin-row">
                            <label>
                                <span>Nombre max d'utilisateurs</span>
                                <input type="number" min={1} step={1} value={form.maxUses} onChange={e => set("maxUses", e.target.value)} placeholder="Illimité"/>
                            </label>
                            <label>
                                <span>Date limite</span>
                                <input type="datetime-local" value={form.expiresAt} onChange={e => set("expiresAt", e.target.value)}/>
                            </label>
                        </div>
                        <label className="gift-admin-check">
                            <input type="checkbox" checked={form.active} onChange={e => set("active", e.target.checked)}/>
                            <span>Code actif (décoché : plus personne ne peut l'utiliser)</span>
                        </label>
                    </fieldset>

                    <fieldset>
                        <legend>Récompenses</legend>
                        <div className="gift-admin-row four">
                            <label><span>Crédits</span><input type="number" min={0} step={1} value={form.credits} onChange={e => set("credits", e.target.value)} placeholder="0"/></label>
                            <label><span>XP du compte</span><input type="number" min={0} step={1} value={form.xp} onChange={e => set("xp", e.target.value)} placeholder="0"/></label>
                            <label><span>Tours de roue</span><input type="number" min={0} step={1} value={form.spins} onChange={e => set("spins", e.target.value)} placeholder="0"/></label>
                            <label><span>Tickets de loterie</span><input type="number" min={0} step={1} value={form.tickets} onChange={e => set("tickets", e.target.value)} placeholder="0"/></label>
                        </div>
                        <label>
                            <span>Objets (fonds, motifs, effets de victoire, dés, billes, jetons…)</span>
                            <div className="gift-admin-add">
                                <input type="text" list="gift-admin-items" value={itemInput} onChange={e => setItemInput(e.target.value)}
                                       onKeyDown={e => {
                                           if (e.key === "Enter") {
                                               e.preventDefault();
                                               addItem();
                                           }
                                       }} placeholder="Chercher un objet (ex. anim-noel-neige)"/>
                                <button type="button" onClick={addItem} disabled={!itemInput.trim()}><FaPlus aria-hidden/> Ajouter</button>
                            </div>
                            <datalist id="gift-admin-items">{items.map(id => <option key={id} value={id}/>)}</datalist>
                        </label>
                        {form.items.length > 0 && <ul className="gift-admin-items">
                            {form.items.map(id => (
                                <li key={id}>
                                    <ItemName id={id}/> <small>{id}</small>
                                    <button type="button" aria-label={`Retirer ${id}`} onClick={() => set("items", form.items.filter(i => i !== id))}><FaTimes/></button>
                                </li>
                            ))}
                        </ul>}
                        <small className="gift-admin-hint">Un objet déjà possédé est remplacé par {GIFT_ITEM_FALLBACK} crédits ; les tickets vont à la loterie de la semaine.</small>
                    </fieldset>

                    <fieldset>
                        <legend>Popup</legend>
                        <label>
                            <span>Titre (vide : « Ton cadeau est arrivé ! »)</span>
                            <input type="text" value={form.popupTitle} onChange={e => set("popupTitle", e.target.value)} maxLength={GIFT_TITLE_MAX}
                                   placeholder="Joyeux Noël !"/>
                        </label>
                        <div className="gift-admin-label-row">
                            <span>Message (vide : message par défaut)</span>
                            <div className="admin-segmented" role="radiogroup" aria-label="Format du message">
                                {(["markdown", "html"] as const).map(f => (
                                    <button key={f} type="button" role="radio" aria-checked={form.popupFormat === f}
                                            className={form.popupFormat === f ? "active" : ""} onClick={() => set("popupFormat", f)}>
                                        {f === "markdown" ? "Markdown" : "HTML"}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <textarea value={form.popupBody} onChange={e => set("popupBody", e.target.value)} rows={9} maxLength={GIFT_BODY_MAX}
                                  aria-label="Message" spellCheck={form.popupFormat === "markdown"}
                                  placeholder={form.popupFormat === "markdown" ? "Un **gros** bisou de Noël !\n\n- ligne 1\n- ligne 2" : "<p>Un <strong>gros</strong> bisou de Noël !</p>"}/>
                        <label>
                            <span>CSS (facultatif, limité à cette popup)</span>
                            <textarea value={form.popupCss} onChange={e => set("popupCss", e.target.value)} rows={6} maxLength={GIFT_CSS_MAX}
                                      className="gift-admin-mono" spellCheck={false} placeholder={EXAMPLE_CSS}/>
                        </label>
                        <small className="gift-admin-hint">Chaque règle ne s'applique qu'à la popup de ce code ; <code>:scope</code> désigne la
                            popup elle-même. Les scripts, iframes, formulaires et gestionnaires d'événements sont retirés du message.</small>
                    </fieldset>

                    {error && <p className="gift-admin-error" role="alert">{error}</p>}
                    <div className="gift-admin-buttons">
                        <button type="submit" className="primary" disabled={busy || !!codeProblem || (customCode && !form.code.trim())}>
                            {busy ? "Enregistrement…" : code ? "Enregistrer" : "Créer le code"}
                        </button>
                        {saved && <span className="gift-admin-saved">Enregistré</span>}
                        {code && code.uses === 0 && <button type="button" className="danger" onClick={() => void remove()}><FaTrash aria-hidden/> Supprimer</button>}
                    </div>
                </form>

                <div className="gift-admin-side">
                    <h3>Aperçu</h3>
                    <div className="gift-admin-preview">
                        <GiftPopupCard label={code?.label ?? (form.mode === "custom" && form.code.trim() ? form.code.trim().toUpperCase() : "A1B2-C3D4")}
                                       popup={{id: code?.id ?? 0, title: form.popupTitle, body: form.popupBody, format: form.popupFormat, css: form.popupCss}}
                                       granted={preview}>
                            <div className="modal-buttons">
                                <button type="button" className="modal-button" tabIndex={-1}>Récupérer</button>
                            </div>
                        </GiftPopupCard>
                    </div>

                    {code && <>
                        <h3>Utilisé par {fr(code.uses)} joueur{code.uses > 1 ? "s" : ""}</h3>
                        {!uses && <Loader label="Chargement…"/>}
                        {uses && uses.length === 0 && <p className="admin-empty">Personne pour l'instant.</p>}
                        {uses && uses.length > 0 && <div className="stats-table-wrap gift-admin-uses">
                            <table className="stats-table">
                                <thead><tr><th>Joueur</th><th>Date</th><th className="text">Reçu</th></tr></thead>
                                <tbody>
                                {uses.map(u => (
                                    <tr key={u.userId}>
                                        <td>{u.username ? <Link to={playerPath(u.username)}>{u.username}</Link> : <small>Compte supprimé</small>}</td>
                                        <td>{when(u.usedAt)}</td>
                                        <td className="text">{rewardsSummary(u.rewards)}</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>}
                    </>}
                </div>
            </div>
        </section>
    );
}

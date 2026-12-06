import {useSyncExternalStore} from "react";
import {shopService} from "./shop.service.ts";
import {defaultStyleId, type StyleKind, STYLE_KINDS} from "../../backend/src/utils/gameStyles.ts";

/*
 * Styles des jeux choisis par le joueur (dés et tapis du Yams, tapis, billes et queue du billard) : lus avec le reste
 * de la boutique (GET /shop), une fois, et partagés dans tout le site. Catalogues : diceSkins.ts, yamsFelts.ts,
 * poolStyles.ts ; identifiants et prix : backend/src/utils/gameStyles.ts.
 */

export type {StyleKind} from "../../backend/src/utils/gameStyles.ts";

// le style de chaque sorte (pas encore lus, ou pas connecté : les classiques)
const DEFAULTS = Object.fromEntries(STYLE_KINDS.map(kind => [kind, defaultStyleId(kind)])) as Record<StyleKind, string>;
let mine: Record<StyleKind, string> = DEFAULTS;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

// Lus une fois (seulement pour un joueur connecté : sinon la requête échoue, et ce sont les classiques)
function load(): Promise<void> {
    loading ??= shopService.state()
        .then(state => {
            mine = Object.fromEntries(STYLE_KINDS.map(kind => [kind, state.styles?.[kind] ?? DEFAULTS[kind]])) as Record<StyleKind, string>;
            notify();
        })
        .catch(() => {
            loading = null;
        });
    return loading;
}

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    void load();
    return () => listeners.delete(listener);
};

// Tous mes styles (un objet qui ne change qu'avec eux)
export const useMyStyles = () => useSyncExternalStore(subscribe, () => mine, () => DEFAULTS);

// Mon style d'une sorte
export const useMyStyle = (kind: StyleKind) => useMyStyles()[kind];

// Style choisi (boutique, page Personnaliser) : appliqué tout de suite
export function setMyStyle(kind: StyleKind, id: string) {
    mine = {...mine, [kind]: id};
    notify();
}

// Choisit un style possédé : le serveur vérifie qu'on l'a, puis il s'applique partout
export async function equipStyle(kind: StyleKind, id: string) {
    await shopService.setStyle(kind, id === DEFAULTS[kind] ? null : id);
    setMyStyle(kind, id);
}

/*
 * Résultats de calculs gardés en mémoire un moment : au plus `max` (les plus anciens partent), pendant `ttlMs`.
 * Deux demandes en même temps partagent le même calcul ; un calcul raté n'est pas gardé.
 */
export function createMemo<T>(max: number, ttlMs: number, now: () => number = Date.now) {
    const entries = new Map<string, { at: number; value: Promise<T> }>();
    return (key: string, compute: () => Promise<T>): Promise<T> => {
        const known = entries.get(key);
        if (known && now() - known.at < ttlMs) return known.value;
        const entry = {at: now(), value: compute()};
        entries.delete(key);
        entries.set(key, entry);
        entry.value.catch(() => {
            if (entries.get(key) === entry) entries.delete(key);
        });
        if (entries.size > max) entries.delete(entries.keys().next().value!);
        return entry.value;
    };
}

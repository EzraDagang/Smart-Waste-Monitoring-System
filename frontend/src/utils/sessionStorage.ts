export const loadJSON = <T,>(key: string, fallback: T): T => {
    try {
        const raw = sessionStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
        return fallback;
    }
};

export const saveJSON = (key: string, value: unknown): void => {
    try {
        sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore quota/storage errors — persistence is best-effort.
    }
};

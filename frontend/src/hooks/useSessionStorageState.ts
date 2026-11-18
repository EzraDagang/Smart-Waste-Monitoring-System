import { useEffect, useState } from 'react';
import { loadJSON, saveJSON } from '../utils/sessionStorage';

export const useSessionStorageState = <T,>(key: string, fallback: T) => {
    const [value, setValue] = useState<T>(() => loadJSON(key, fallback));

    useEffect(() => {
        saveJSON(key, value);
    }, [key, value]);

    return [value, setValue] as const;
};

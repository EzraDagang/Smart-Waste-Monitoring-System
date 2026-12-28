import { useSyncExternalStore } from 'react';

// Keep in step with the breakpoint in styles/responsive.css.
const MOBILE_QUERY = '(max-width: 767px)';

const subscribe = (onChange: () => void) => {
    const query = window.matchMedia?.(MOBILE_QUERY);
    query?.addEventListener('change', onChange);
    return () => query?.removeEventListener('change', onChange);
};

// Environments without matchMedia get the desktop layout.
const getSnapshot = () => window.matchMedia?.(MOBILE_QUERY).matches ?? false;

export const useIsMobile = () => useSyncExternalStore(subscribe, getSnapshot);

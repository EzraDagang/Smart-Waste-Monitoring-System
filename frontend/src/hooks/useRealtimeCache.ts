// A shared, non-reactive cache fed by the initial fetch and subsequent SSE events.
import {useCallback, useEffect, useState} from 'react';
import type { QueryKey } from '@tanstack/react-query';

type EntityItem<T> = T extends (infer U)[] ? U : T;

export interface SSEDatabasePayload<T = unknown> {
    eventType: 'INSERT' | 'UPDATE' | 'DELETE';
    new: T | null;
    old: Partial<T> | null;
}

interface RealtimeCacheConfig<T> {
    queryKey: QueryKey;
    fetcher: () => Promise<T>;
    streamUrl: string;
    eventName?: string;
    idField?: keyof EntityItem<T>;
    mapRow?: (row: unknown) => EntityItem<T>;
    includeRow?: (row: EntityItem<T>) => boolean;
    sorter?: (data: T) => T;
}

interface CacheEntry<T> {
    data?: T;
    pending?: Promise<T>;
    source?: EventSource;
    version: number;
}

const entries = new Map<string, CacheEntry<unknown>>();

function applyEvent<T>(data: T, payload: SSEDatabasePayload, config: RealtimeCacheConfig<T>): T {
    const mappedNew = payload.new == null ? null : config.mapRow ? config.mapRow(payload.new) : payload.new;
    const mappedOld = payload.old == null ? null : config.mapRow ? config.mapRow(payload.old) : payload.old;
    const idField = String(config.idField ?? 'id');

    if (Array.isArray(data)) {
        const items = data as Record<string, unknown>[];
        const next = mappedNew as Record<string, unknown> | null;
        const old = mappedOld as Record<string, unknown> | null;
        const includesNext = next && (!config.includeRow || config.includeRow(next as EntityItem<T>));
        if (payload.eventType === 'INSERT' && next) {
            return (!includesNext || items.some(item => item[idField] === next[idField]) ? items : [...items, next]) as T;
        }
        if (payload.eventType === 'UPDATE' && next) {
            if (!includesNext) return items.filter(item => item[idField] !== next[idField]) as T;
            return (items.some(item => item[idField] === next[idField])
                ? items.map(item => item[idField] === next[idField] ? next : item)
                : [...items, next]) as T;
        }
        if (payload.eventType === 'DELETE' && old) {
            return items.filter(item => item[idField] !== old[idField]) as T;
        }
        return data;
    }

    return (mappedNew ?? data) as T;
}

function connect<T>(entry: CacheEntry<T>, config: RealtimeCacheConfig<T>) {
    if (!config.streamUrl || entry.source) return;

    const source = new EventSource(config.streamUrl);
    entry.source = source;
    const onEvent = (event: MessageEvent) => {
        try {
            const payload: unknown = JSON.parse(event.data);
            console.log('[RealtimeCache] a payload received', payload);
            if (entry.data === undefined) return;
            entry.version++;
            if (payload && typeof payload === 'object' && 'eventType' in payload && ('new' in payload || 'old' in payload)) {
                entry.data = applyEvent(entry.data, payload as SSEDatabasePayload, config);
            } else {
                entry.data = payload as T;
            }
            // Intentionally do not notify mounted pages. They read a snapshot on entry.
        } catch (error) {
            console.error('[RealtimeCache] Failed to process SSE message:', error);
        }
    };

    if (config.eventName && config.eventName !== 'message') {
        source.addEventListener(config.eventName, onEvent);
    } else {
        source.onmessage = onEvent;
    }
    source.onerror = error => console.error(`[RealtimeCache] SSE connection error on ${config.streamUrl}:`, error);
}

export function useRealtimeCache<T>(config: RealtimeCacheConfig<T>) {
    const cacheKey = JSON.stringify(config.queryKey);
    let entry = entries.get(cacheKey) as CacheEntry<T> | undefined;
    if (!entry) {
        entry = { version: 0 };
        entries.set(cacheKey, entry as CacheEntry<unknown>);
    }
    const cache = entry;

    const [snapshot, setSnapshot] = useState<{ data?: T; isLoading: boolean; error: Error | null }>(() => ({
        data: cache.data === undefined ? undefined : config.sorter ? config.sorter(cache.data) : cache.data,
        isLoading: cache.data === undefined,
        error: null,
    }));

    useEffect(() => {
        let mounted = true;
        if (cache.data !== undefined) {
            setSnapshot({ data: config.sorter ? config.sorter(cache.data) : cache.data, isLoading: false, error: null });
            connect(cache, config);
        } else {
            const pending = cache.pending ?? (cache.pending = config.fetcher().then(data => {
                if (cache.data === undefined) cache.data = data;
                connect(cache, config);
                return cache.data;
            }).finally(() => { cache.pending = undefined; }));

            pending.then(data => {
                if (!mounted) return;
                setSnapshot({ data: config.sorter ? config.sorter(data) : data, isLoading: false, error: null });
            }).catch(error => {
                if (mounted) setSnapshot({ isLoading: false, error: error instanceof Error ? error : new Error(String(error)) });
            });
        }
        return () => { mounted = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cacheKey]);

    // Refresh from the API after a local mutation, independent of SSE timing.
    const sync = useCallback(async () => {
        setSnapshot(prev => ({ ...prev, isLoading: true }));
        try {
            const freshData = await config.fetcher();
            const processed = config.sorter ? config.sorter(freshData) : freshData;

            cache.data = processed;
            setSnapshot({ data: processed, isLoading: false, error: null });
        } catch (err) {
            const error = err instanceof Error ? err : new Error(String(err));
            setSnapshot(prev => ({ ...prev, isLoading: false, error }));
        }
    }, [cache, config]);

    // 3. Pull latest changes accumulated in background SSE map without calling API
    const syncWithCache = useCallback(() => {
        if (cache.data !== undefined) {
            const processed = config.sorter ? config.sorter(cache.data) : cache.data;
            setSnapshot({ data: processed, isLoading: false, error: null });
        }
    }, [cache, config]);

    return {
        data: snapshot.data,
        isLoading: snapshot.isLoading,
        isError: snapshot.error !== null,
        error: snapshot.error,
        sync,          // Fetch authoritative data after local changes
        syncWithCache, // Call to pull accumulated background SSE patches into view
    };
}

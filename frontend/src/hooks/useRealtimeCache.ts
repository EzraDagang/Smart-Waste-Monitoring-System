// A shared cache fed by the initial fetch and subsequent SSE events.
import {useCallback, useEffect, useState} from 'react';
import type { QueryKey } from '@tanstack/react-query';
import { fetchEventSource } from '@microsoft/fetch-event-source';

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
    getAccessToken?: () => Promise<string | undefined>;
    eventName?: string;
    idField?: keyof EntityItem<T>;
    mapRow?: (row: unknown) => EntityItem<T>;
    includeRow?: (row: EntityItem<T>) => boolean;
    sorter?: (data: T) => T;
}

interface CacheEntry<T> {
    data?: T;
    pending?: Promise<T>;
    disconnect?: () => void;
    listeners: Set<(data: T) => void>;
    pendingUpdates: Array<(data: T) => T>;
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

function update<T>(entry: CacheEntry<T>, apply: (data: T) => T) {
    if (entry.pending) entry.pendingUpdates.push(apply);
    if (entry.data === undefined) return;
    const latest = apply(entry.data);
    entry.data = latest;
    entry.listeners.forEach(listener => listener(latest));
}

function refresh<T>(entry: CacheEntry<T>, config: RealtimeCacheConfig<T>): Promise<T> {
    return entry.pending ?? (entry.pending = config.fetcher().then(data => {
        const latest = entry.pendingUpdates.reduce((current, apply) => apply(current), data);
        entry.data = latest;
        entry.listeners.forEach(listener => listener(latest));
        return latest;
    }).finally(() => {
        entry.pending = undefined;
        entry.pendingUpdates = [];
    }));
}

function connect<T>(entry: CacheEntry<T>, config: RealtimeCacheConfig<T>) {
    if (!config.streamUrl || entry.disconnect || !entry.listeners.size) return;

    const onOpen = () => {
        // Reload after connecting so changes missed while disconnected are reflected.
        const reload = () => refresh(entry, config);
        const reloaded = entry.pending ? entry.pending.then(reload, reload) : reload();
        void reloaded.catch(error => console.error('[RealtimeCache] Failed to refresh after connecting:', error));
    };
    const onEvent = (data: string) => {
        try {
            const payload: unknown = JSON.parse(data);
            if (payload && typeof payload === 'object' && 'eventType' in payload && ('new' in payload || 'old' in payload)) {
                update(entry, current => applyEvent(current, payload as SSEDatabasePayload, config));
            } else {
                update(entry, () => payload as T);
            }
        } catch (error) {
            console.error('[RealtimeCache] Failed to process SSE message:', error);
        }
    };

    const eventName = config.eventName ?? 'message';
    const getAccessToken = config.getAccessToken;
    if (getAccessToken) {
        const controller = new AbortController();
        entry.disconnect = () => controller.abort();
        void fetchEventSource(config.streamUrl, {
            signal: controller.signal,
            openWhenHidden: true,
            fetch: async (input, init) => {
                const token = await getAccessToken();
                const headers = new Headers(init?.headers);
                if (token) headers.set('Authorization', `Bearer ${token}`);
                return fetch(input, { ...init, headers });
            },
            async onopen(response) {
                if (!response.ok || !response.headers.get('content-type')?.startsWith('text/event-stream')) {
                    throw new Error(`Could not open SSE stream (${response.status})`);
                }
                onOpen();
            },
            onmessage: event => {
                if ((event.event || 'message') === eventName) onEvent(event.data);
            },
            onclose: () => { throw new Error('SSE stream closed'); },
            onerror: error => {
                console.error(`[RealtimeCache] SSE connection error on ${config.streamUrl}:`, error);
                return 3000;
            },
        });
        return;
    }

    const source = new EventSource(config.streamUrl);
    entry.disconnect = () => source.close();
    source.onopen = onOpen;
    source.addEventListener(eventName, event => onEvent((event as MessageEvent).data));
    source.onerror = error => console.error(`[RealtimeCache] SSE connection error on ${config.streamUrl}:`, error);
}

export function useRealtimeCache<T>(config: RealtimeCacheConfig<T>) {
    const cacheKey = JSON.stringify(config.queryKey);
    let entry = entries.get(cacheKey) as CacheEntry<T> | undefined;
    if (!entry) {
        entry = { listeners: new Set(), pendingUpdates: [] };
        entries.set(cacheKey, entry as CacheEntry<unknown>);
    }
    const cache = entry;

    const [snapshot, setSnapshot] = useState<{ data?: T; isLoading: boolean; error: Error | null }>(() => ({
        data: cache.data === undefined ? undefined : config.sorter ? config.sorter(cache.data) : cache.data,
        isLoading: cache.data === undefined,
        error: null,
    }));

    useEffect(() => {
        const receive = (data: T) => {
            setSnapshot({ data: config.sorter ? config.sorter(data) : data, isLoading: false, error: null });
        };
        cache.listeners.add(receive);
        if (cache.data !== undefined) {
            receive(cache.data);
            connect(cache, config);
        } else {
            refresh(cache, config).then(() => {
                if (cache.listeners.has(receive)) connect(cache, config);
            }).catch(error => {
                if (cache.listeners.has(receive)) {
                    setSnapshot({ isLoading: false, error: error instanceof Error ? error : new Error(String(error)) });
                }
            });
        }
        return () => {
            cache.listeners.delete(receive);
            if (!cache.listeners.size && config.getAccessToken) {
                cache.disconnect?.();
                cache.disconnect = undefined;
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cacheKey]);

    // Refresh from the API after a local mutation, independent of SSE timing.
    const sync = useCallback(async () => {
        setSnapshot(prev => ({ ...prev, isLoading: true }));
        try {
            await refresh(cache, config);
            connect(cache, config);
        } catch (err) {
            const error = err instanceof Error ? err : new Error(String(err));
            setSnapshot(prev => ({ ...prev, isLoading: false, error }));
        }
    }, [cache, config]);

    const updateData = useCallback((apply: (data: T) => T) => update(cache, apply), [cache]);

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
        syncWithCache,
        updateData,
    };
}

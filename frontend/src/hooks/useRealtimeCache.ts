// src/hooks/useRealtimeCache.ts
import { useEffect, useMemo, useRef } from 'react';
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';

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
    sorter?: (data: T) => T;
}

// Global registry to persist connections and listeners across route changes
const activeEventSources = new Map<string, EventSource>();

export function useRealtimeCache<T>({
                                        queryKey,
                                        fetcher,
                                        streamUrl,
                                        eventName = 'message',
                                        idField = 'id' as keyof EntityItem<T>,
                                        mapRow,
                                        sorter,
                                    }: RealtimeCacheConfig<T>) {
    const queryClient = useQueryClient();

    // 1. Keep a fresh ref to mapRow so background updates use the latest parser
    const mapRowRef = useRef(mapRow);
    useEffect(() => {
        mapRowRef.current = mapRow;
    }, [mapRow]);

    // 2. Fetcher + Indefinite Cache
    const query = useQuery<T>({
            queryKey,
            queryFn: fetcher,
            staleTime: Infinity,
            gcTime: 1000 * 60 * 60 * 24,
        refetchOnWindowFocus: false,
        refetchOnMount: false,
        refetchOnReconnect: false,
});

    // 3. Persistent SSE Listener
    useEffect(() => {
        if (!streamUrl) return;

        const streamKey = `${streamUrl}::${eventName}`;
        const key = String(idField);

        // Check if connection ALREADY exists
        let eventSource = activeEventSources.get(streamKey);

        if (!eventSource) {
            // ONLY create connection & attach handler ONCE globally
            eventSource = new EventSource(streamUrl);
            activeEventSources.set(streamKey, eventSource);

            const isSSEPayload = (p: unknown): p is SSEDatabasePayload =>
                Boolean(p && typeof p === 'object' && 'eventType' in p && ('new' in p || 'old' in p));

            // Extracted array mutation reducer to isolate switch-case complexity
            const handleArrayChanges = <TItem extends Record<string, unknown>>(
                items: TItem[],
                eventType: string,
                key: string,
                mappedNew: TItem | null,
                mappedOld: TItem | null
            ): TItem[] => {
                if (eventType === 'INSERT' && mappedNew) {
                    const exists = items.some((item) => item[key] === mappedNew[key]);
                    return exists ? items : [...items, mappedNew];
                }
                if (eventType === 'UPDATE' && mappedNew) {
                    return items.map((item) => (item[key] === mappedNew[key] ? mappedNew : item));
                }
                if (eventType === 'DELETE' && mappedOld) {
                    return items.filter((item) => item[key] !== mappedOld[key]);
                }
                return items;
            };

            const handleEvent = (event: MessageEvent) => {
                try {
                    const payload = JSON.parse(event.data);
                    console.log(`[SSE Received]:`, payload);

                    queryClient.setQueryData<T>(queryKey, (oldData) => {
                        if (!oldData) return oldData;

                        if (!isSSEPayload(payload)) {
                            return payload as T;
                        }

                        const { eventType, new: newRow, old: oldRow } = payload;
                        const mapper = mapRowRef.current;

                        const transformRow = (row: typeof newRow) => {
                            if (row == null) return null;
                            return mapper ? mapper(row) : row;
                        };
                        const mappedNew = transformRow(newRow) as Record<string, unknown> | null;
                        const mappedOld = transformRow(oldRow) as Record<string, unknown> | null;

                        if (Array.isArray(oldData)) {
                            return handleArrayChanges(
                                oldData as Record<string, unknown>[],
                                eventType,
                                key,
                                mappedNew,
                                mappedOld
                            ) as unknown as T;
                        }

                        return (mappedNew ?? oldData) as T;
                    });
                } catch (err) {
                    console.error(`[RealtimeCache] Failed to process SSE message:`, err);
                }
            };

            if (eventName === 'message') {
                eventSource.onmessage = handleEvent;
            } else {
                eventSource.addEventListener(eventName, handleEvent);
            }

            eventSource.onerror = (err) => {
                console.error(`[RealtimeCache] SSE connection error on ${streamUrl}:`, err);
            };
        }

        // NO cleanup removing event listener here!
        // Connection & listener remain active in background across all routes.
    }, [streamUrl, eventName, queryClient, JSON.stringify(queryKey), idField]);

    // 4. Memoized Sorter output
    const sortedData = useMemo(() => {
        if (!query.data || !sorter) return query.data;
        return sorter(query.data);
    }, [query.data, sorter]);

    return {
        data: sortedData,
        isLoading: query.isLoading,
        isError: query.isError,
        error: query.error,
    };
}
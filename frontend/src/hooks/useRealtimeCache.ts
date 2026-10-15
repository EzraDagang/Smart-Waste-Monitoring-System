// src/hooks/useRealtimeCache.ts
import { useEffect } from 'react';
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';

// Utility type to safely unwrap items if T is an array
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
}

export function useRealtimeCache<T>({
                                        queryKey,
                                        fetcher,
                                        streamUrl,
                                        eventName = 'message',
                                        idField = 'id' as keyof EntityItem<T>,
                                        mapRow,
                                    }: RealtimeCacheConfig<T>) {
    const queryClient = useQueryClient();

    // 1. Single Fetch + Indefinite In-Memory Cache
    const query = useQuery<T>({
        queryKey,
        queryFn: fetcher,
        staleTime: Infinity,          // Never auto-refetch on timer
        gcTime: 1000 * 60 * 60 * 24,  // Retain in-memory cache for 24 hours
        refetchOnWindowFocus: false,  // Don't refetch on tab switch
        refetchOnMount: false,        // Reuse existing cache across route navigation
        refetchOnReconnect: false,    // Don't refetch on network reconnect
    });

    // 2. Generic SSE Listener with Safe Dynamic Array/Object Mutation
    useEffect(() => {
        if (!streamUrl) return;

        const eventSource = new EventSource(streamUrl);
        const key = String(idField); // Convert key to string once for index access

        const handleEvent = (event: MessageEvent) => {
            try {
                const payload = JSON.parse(event.data);
                console.log(payload);
                queryClient.setQueryData<T>(queryKey, (oldData) => {
                    // Case A: Payload is a DB Delta Packet ({ eventType, new, old })
                    if (
                        payload &&
                        typeof payload === 'object' &&
                        'eventType' in payload &&
                        ('new' in payload || 'old' in payload)
                    ) {
                        const { eventType, new: newRow, old: oldRow } = payload as SSEDatabasePayload;

                        // Apply mapRow converter if provided
                        const mappedNew = newRow != null ? (mapRow ? mapRow(newRow) : newRow) : null;
                        const mappedOld = oldRow != null ? (mapRow ? mapRow(oldRow) : oldRow) : null;

                        // If the cache currently holds an array (Collection-level caching)
                        if (Array.isArray(oldData)) {
                            switch (eventType) {
                                case 'INSERT': {
                                    if (!mappedNew) return oldData;
                                    const newRecord = mappedNew as Record<string, unknown>;
                                    const exists = oldData.some(
                                        (item) => (item as Record<string, unknown>)[key] === newRecord[key]
                                    );
                                    return (exists ? oldData : [...oldData, mappedNew]) as unknown as T;
                                }
                                case 'UPDATE': {
                                    if (!mappedNew) return oldData;
                                    const newRecord = mappedNew as Record<string, unknown>;
                                    return oldData.map((item) =>
                                        (item as Record<string, unknown>)[key] === newRecord[key] ? mappedNew : item
                                    ) as unknown as T;
                                }
                                case 'DELETE': {
                                    if (!mappedOld) return oldData;
                                    const oldRecord = mappedOld as Record<string, unknown>;
                                    return oldData.filter(
                                        (item) => (item as Record<string, unknown>)[key] !== oldRecord[key]
                                    ) as unknown as T;
                                }
                                default:
                                    return oldData;
                            }
                        }

                        // If the cache holds a single object row
                        return (mappedNew ?? oldData) as T;
                    }

                    // Case B: Payload is the Direct/Whole Updated Object or Array
                    return payload as T;
                });
            } catch (err) {
                console.error(`[RealtimeCache] Failed to parse SSE event for ${JSON.stringify(queryKey)}:`, err);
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

        return () => {
            if (eventName !== 'message') {
                eventSource.removeEventListener(eventName, handleEvent);
            }
            eventSource.close();
        };
    }, [streamUrl, eventName, queryClient, JSON.stringify(queryKey), idField, mapRow]);

    return {
        data: query.data,
        isLoading: query.isLoading,
        isError: query.isError,
        error: query.error,
    };
}
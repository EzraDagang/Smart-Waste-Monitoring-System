import { useMemo, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {type CollectionPoint, getCollectionPoints} from "../services/collectionService.ts";
import type {Cache} from "../types/Cache.ts";

export function useCollectionPoints(): Cache<CollectionPoint[]> & {
    allPoints: CollectionPoint[];
    activePoints: CollectionPoint[];
} {
    const queryClient = useQueryClient();

    const query = useQuery({
        queryKey: ['collection-points'],
        queryFn: () => getCollectionPoints(),
        staleTime: 1000 * 60 * 30,
    });

    const allPoints = useMemo(() => query.data ?? [], [query.data]);

    const activePoints = useMemo(
        () => allPoints.filter((cp) => cp.isActive),
        [allPoints]
    );

    // Marks the query stale & refetches if mounted (React Query's equivalent of syncing)
    const sync = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: ['collection-points'] });
    }, [queryClient]);

    // Forces an immediate network fetch regardless of staleTime
    const refetch = useCallback(() => {
        void query.refetch();
    }, [query]);

    return {
        activePoints: activePoints,
        allPoints: allPoints,
        isLoading: query.isLoading,
        data: allPoints,
        sync,
        refetch
    };
}
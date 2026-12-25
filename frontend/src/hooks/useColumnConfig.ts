// src/hooks/useColumnConfig.ts
import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getColumnConfig } from '../services/configService.ts';

const columnConfigQueryKey = ['allConfigs'] as const;

export function useColumnConfig() {
    const queryClient = useQueryClient();
    const query = useQuery({
        queryKey: columnConfigQueryKey,
        queryFn: () => getColumnConfig(),
        staleTime: 1000 * 60 * 30,
    });

    const activeConfigs = useMemo(
        () => (query.data ?? [])
            .filter(config => config.isActive)
            .sort((a, b) => (a.id ?? 0) - (b.id ?? 0)),
        [query.data]
    );

    const syncColumnConfig = useCallback(
        () => queryClient.invalidateQueries({ queryKey: columnConfigQueryKey }),
        [queryClient]
    );

    return {
        isLoading: query.isLoading,
        data: activeConfigs,
        syncColumnConfig,
    };
}

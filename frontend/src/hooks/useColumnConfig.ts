// src/hooks/useColumnConfig.ts
import { useMemo } from 'react';
import { useRealtimeCache } from './useRealtimeCache.js';
import type { FieldConfig, FieldConfigAPIResponse } from '../types/FieldConfig.ts';
import { fieldConfigAPIListTODataList } from '../types/FieldConfig.ts';
import { getColumnConfig } from '../services/configService.ts';
import { API_BASE_URL } from '../services/apiFetch.ts';

const mapRow = (row: unknown): FieldConfig =>
    fieldConfigAPIListTODataList([row as FieldConfigAPIResponse])[0];

export function useColumnConfig() {
    const cache = useRealtimeCache<FieldConfig[]>({
        queryKey: ['allConfigs'],
        fetcher: () => getColumnConfig(),
        streamUrl: API_BASE_URL + '/config/stream/columnConfig',
        eventName: 'column_config_updated',
        idField: 'id',
        mapRow,
    });

    // Encapsulate active filtering inside the hook with stable memory reference
    const activeConfigs = useMemo(
        () => cache.data?.filter((config) => config.isActive) ?? [],
        [cache.data]
    );

    return {
        ...cache,
        data: activeConfigs,
    };
}
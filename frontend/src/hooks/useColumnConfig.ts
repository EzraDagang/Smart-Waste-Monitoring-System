import { useRealtimeCache } from './useRealtimeCache.js';
import type {FieldConfig} from "../types/FieldConfig.ts";
import {getColumnConfig} from "../services/configService.ts";
import {API_BASE_URL} from "../services/apiFetch.ts";


export function useColumnConfig() {
    return useRealtimeCache<FieldConfig[]>({
        queryKey: ['allConfigs'],
        fetcher: () => getColumnConfig(),
        streamUrl: API_BASE_URL+ '/config/stream',
        eventName: 'configs_table_changed',
        idField: 'key'
    });
}
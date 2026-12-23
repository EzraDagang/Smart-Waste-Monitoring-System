export enum SubscriptionId {
    COLUMN_CONFIGS = 'COLUMN_CONFIGS',
    COLLECTION_POINTS = 'COLLECTION_POINTS',
}

export interface SubscriptionConfig {
    id: SubscriptionId;
    channelName: string;
    table: string;
    eventName: string;
    getTopic: (payload?: any) => string;
    extractData: (payload: any) => any;
}

export const realtimeSubscriptions: SubscriptionConfig[] = [
    {
        id: SubscriptionId.COLUMN_CONFIGS,
        channelName: 'db-column-configs',
        table: 'waste_columns',
        eventName: 'column_config_updated',
        getTopic: () => `all_column_configs`,
        extractData: (payload) => payload,
    },
    {
        id: SubscriptionId.COLLECTION_POINTS,
        channelName: 'db-collection-point',
        table: 'collection_point',
        eventName: 'collection_point_updated',
        getTopic: () => 'collection_point_cache',
        extractData: (payload)=> payload
    }
];

// O(1) Lookup Map built once at module load
const subscriptionMap = new Map<SubscriptionId, SubscriptionConfig>(
    realtimeSubscriptions.map((sub) => [sub.id, sub])
);

/**
 * Retrieve a subscription configuration by its strongly-typed SubscriptionId
 */
export function getSubsById(id: SubscriptionId): SubscriptionConfig {
    const config = subscriptionMap.get(id);
    if (!config) {
        throw new Error(`[RealtimeRegistry] SubscriptionConfig not found for id: ${id}`);
    }
    return config;
}
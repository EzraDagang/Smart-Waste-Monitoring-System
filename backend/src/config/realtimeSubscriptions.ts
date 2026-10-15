export enum SubscriptionId {
    COLUMN_CONFIGS = 'COLUMN_CONFIGS',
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
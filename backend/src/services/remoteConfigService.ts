import {RealtimeChannel} from '@supabase/supabase-js';
import {supabaseClient} from '../config/databaseConnection.js';
import {LogLevels, logService} from "../utils/logger.js";

// Define row structure based on your database schema
export interface ConfigRow {
    config_key: CONFIG_KEYS;
    config_value: unknown;
}

export enum CONFIG_KEYS {
    LOG_LEVEL = "log_level"
}

class RemoteConfigService {
    private cache: Map<CONFIG_KEYS, unknown>;
    private subscriptions: Map<string, RealtimeChannel>;
    private tableName = 'config'; // Set your actual table name here

    constructor() {
        this.cache = new Map<CONFIG_KEYS, unknown>();
        this.subscriptions = new Map<string, RealtimeChannel>();
    }

    /**
     * Safe helper to parse JSON strings or return directly if already object/jsonb
     */
    private parseConfigValue(value: unknown): unknown {
        if (typeof value === 'string') {
            const trimmed = value.trim();

            // Attempt JSON parsing only for JSON Objects or Arrays
            if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                try {
                    return JSON.parse(trimmed);
                } catch (err) {
                    logService(
                        "RemoteConfigService",
                        "parseConfigValue",
                        LogLevels.WARN,
                        `Failed to parse JSON string config value: '${value}'`,
                        err
                    );
                    return value;
                }
            }

            // Return plain text strings (e.g. "INFO", "debug") directly without throwing or logging warnings
            return value;
        }

        return value;
    }

    /**
     * Initializes config service on server boot: loads initial keys and listens for updates.
     */
    async init(): Promise<void> {
        const configKeys = Object.values(CONFIG_KEYS);

        if (!configKeys.length) return;

        // 1. Initial bulk fetch from database
        const { data, error } = await supabaseClient
            .from(this.tableName)
            .select('config_key, config_value')
            .in('config_key', configKeys);

        if (error) {
            logService("RemoteConfigService", "init", LogLevels.ERROR, `Initial load failed:'`, error.message)
        } else if (data) {
            (data as ConfigRow[]).forEach((row) => {
                const parsedValue = this.parseConfigValue(row.config_value);
                this.cache.set(row.config_key, parsedValue);
            });
            logService("RemoteConfigService", "init", LogLevels.INFO, `Loaded initial configurations into memory`)
        }

        // 2. Subscribe to REALTIME updates for EACH key individually
        configKeys.forEach((key) => this.subscribeToKey(key));
    }

    /**
     * Subscribes strictly to changes for a single row matching config_key
     */
    subscribeToKey(key: CONFIG_KEYS): void {
        if (this.subscriptions.has(key)) return;

        try {
            const channel: RealtimeChannel = supabaseClient
                .channel(`config-${key}`)
                .on(
                    'postgres_changes',
                    {
                        event: '*', // Catch INSERT, UPDATE, DELETE
                        schema: 'public',
                        table: this.tableName,
                        filter: `config_key=eq.${key}`,
                    },
                    (payload) => {
                        logService("RemoteConfigService", "subscribeToKey", LogLevels.DEBUG, `Raw event received for '${key}':`, payload);

                        if (!payload || typeof payload !== 'object') return;

                        const eventRow = payload.eventType === 'DELETE' ? payload.old : payload.new;
                        if (eventRow && 'config_key' in eventRow && eventRow.config_key !== key) return;

                        // Handle DELETE event
                        if (payload.eventType === 'DELETE') {
                            this.cache.delete(key);
                            logService("RemoteConfigService", "subscribeToKey", LogLevels.WARN, `Configuration '${key}' was deleted from DB`);
                            return;
                        }

                        // Handle UPDATE / INSERT events
                        if (payload.new && 'config_value' in payload.new) {
                            const rawVal = (payload.new as ConfigRow).config_value;
                            const newValue = this.parseConfigValue(rawVal);

                            this.cache.set(key, newValue);
                            logService("RemoteConfigService", "subscribeToKey", LogLevels.DEBUG, `Cache updated for '${key}':`, newValue);
                        }
                    }
                )
                .subscribe((status: string, err?: Error) => {
                    if (status === 'SUBSCRIBED') {
                        logService("RemoteConfigService", "subscribeToKey", LogLevels.DEBUG, `Subscribed to realtime updates for row: '${key}'`);
                    } else if (err || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                        logService("RemoteConfigService", "subscribeToKey", LogLevels.ERROR, `Realtime subscription failed for '${key}':`, err?.message ?? status);
                    }
                });

            this.subscriptions.set(key, channel);
        } catch (error) {
            logService("RemoteConfigService", "subscribeToKey", LogLevels.ERROR, `Failed to set up realtime subscription for '${key}'`,
                error instanceof Error ? error.message : String(error));
        }
    }

    /**
     * Retrieves a configuration from in-memory cache with optional generic type safety
     */
    get<T = unknown>(key: CONFIG_KEYS, fallback: T): T{
        if (this.cache.has(key)) {
            return this.cache.get(key) as T;
        }
        return fallback;
    }
}

// Export singleton instance using ES Module export
export const remoteConfigService = new RemoteConfigService();
export default remoteConfigService;

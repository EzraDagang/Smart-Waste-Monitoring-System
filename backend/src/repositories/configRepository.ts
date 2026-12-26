import { supabaseClient } from '../config/databaseConnection.js';

export function getValue(key: string) {
    return supabaseClient.from('config').select('config_value').eq('config_key', key).single();
}

export function upsertValue(key: string, value: unknown) {
    return supabaseClient.from('config').upsert({ config_key: key, config_value: value }, { onConflict: 'config_key' });
}

export function getValues(configKeys: string[]) {
    return supabaseClient.from('config').select('config_key, config_value').in('config_key', configKeys);
}

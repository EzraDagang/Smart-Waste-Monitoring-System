import { supabaseAdmin } from "../config/supabase.js";

const log = (method: string, level: 'INFO' | 'ERROR', message: string, data?: any) => {
    console.log(`[${new Date().toISOString()}] [ConfigServices.${method}] [${level}] - ${message} ${data ? '| Data: ' + JSON.stringify(data) : ''}`);
};

class ConfigServices {
    async getConfig(key: string) {
        log('getConfig', 'INFO', `Fetching config for key: ${key}`);
        const { data, error } = await supabaseAdmin
            .from('config')
            .select('config_value')
            .eq('config_key', key)
            .single();
            
        if (error) {
            log('getConfig', 'ERROR', `Error fetching config for ${key}`, error);
            throw error;
        }
        return typeof data.config_value === 'string' ? JSON.parse(data.config_value) : data.config_value;
    }

    async updateConfig(key: string, value: any) {
        log('updateConfig', 'INFO', `Updating config for key: ${key}`);
        
        const valueToStore = JSON.stringify(value);
        
        // Try to update, if not found insert
        const { data: existing, error: fetchError } = await supabaseAdmin
            .from('config')
            .select('id')
            .eq('config_key', key)
            .maybeSingle();
            
        if (fetchError) throw fetchError;

        if (existing) {
            const { error: updateError } = await supabaseAdmin
                .from('config')
                .update({ config_value: valueToStore })
                .eq('config_key', key);
            if (updateError) throw updateError;
        } else {
            const { error: insertError } = await supabaseAdmin
                .from('config')
                .insert({ config_key: key, config_value: valueToStore });
            if (insertError) throw insertError;
        }
        
        log('updateConfig', 'INFO', `Successfully updated config for key: ${key}`);
        return true;
    }
}

export default new ConfigServices();
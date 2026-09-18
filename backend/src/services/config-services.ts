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

        const { error } = await supabaseAdmin
            .from('config')
            .upsert(
                { config_key: key, config_value: value },
                { onConflict: 'config_key' }
            );

        if (error) {
            log('updateConfig', 'ERROR', `Error upserting config for ${key}`, error);
            throw error;
        }

        log('updateConfig', 'INFO', `Successfully updated config for key: ${key}`);
        return true;
    }

    async getColumnConfig(){
        log('getColumnConfig', 'INFO', `Getting all column configurations`);
        const { data, error } = await supabaseAdmin
            .from("waste_columns")
            .select("*")
            .eq("is_active", true)
            .order('id', {ascending: true});

        if (error) {
            log('getColumnConfig', 'ERROR', `Error getting column configurations`, error);
            throw error;
        }

        return data
    }

    async toggleFormConfig(colName: string){
        log('toggleFormConfig', 'INFO', `toggling the config for column: ` + colName);
        const { data, error } = await supabaseAdmin.rpc("toggle_field_is_in_form", {
            col_name: colName
        })

        if (error) {
            log('toggleFormConfig', 'ERROR', `Error toggling the config for column: ` + colName, error);
            throw error;
        }

        return data
    }
}

export default new ConfigServices();
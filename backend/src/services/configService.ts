import { supabaseClient } from "../config/databaseConnection.js";
import {LogLevels, logService} from "../utils/logger.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("ConfigService", method, level, message, data)
};

class ConfigService {
    async getConfig(key: string) {
        log('getConfig', LogLevels.DEBUG, `Fetching config for key: ${key}`);
        const { data, error } = await supabaseClient
            .from('config')
            .select('config_value')
            .eq('config_key', key)
            .single();

        if (error) {
            log('getConfig', LogLevels.ERROR, `Error fetching config for ${key}`, error);
            throw error;
        }
        return typeof data.config_value === 'string' ? JSON.parse(data.config_value) : data.config_value;
    }

    async updateConfig(key: string, value: any) {
        log('updateConfig', LogLevels.DEBUG, `Updating config for key: ${key}`);

        const { error } = await supabaseClient
            .from('config')
            .upsert(
                { config_key: key, config_value: value },
                { onConflict: 'config_key' }
            );

        if (error) {
            log('updateConfig', LogLevels.ERROR, `Error upserting config for ${key}`, error);
            throw error;
        }

        log('updateConfig', LogLevels.DEBUG, `Successfully updated config for key: ${key}`);
        return true;
    }

    async getColumnConfig(){
        log('getColumnConfig', LogLevels.DEBUG, `Getting all column configurations`);
        const { data, error } = await supabaseClient
            .from("waste_columns")
            .select("*")
            .eq("is_active", true)
            .order('id', {ascending: true});

        if (error) {
            log('getColumnConfig', LogLevels.ERROR, `Error getting column configurations`, error);
            throw error;
        }

        return data
    }

    async toggleFormConfig(colName: string){
        log('toggleFormConfig', LogLevels.DEBUG, `toggling the config for column: ` + colName);
        const { data, error } = await supabaseClient.rpc("toggle_field_is_in_form", {
            col_name: colName
        })

        if (error) {
            log('toggleFormConfig', LogLevels.ERROR, `Error toggling the config for column: ` + colName, error);
            throw error;
        }

        return data
    }
}

export default new ConfigService();

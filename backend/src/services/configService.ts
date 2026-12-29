import * as wasteColumnOperations from '../db/operations/wasteColumnOperations.js';
import * as wasteColumnsRepository from '../repositories/wasteColumnsRepository.js';
import * as configRepository from '../repositories/configRepository.js';
import {LogLevels, logService} from "../utils/logger.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("ConfigService", method, level, message, data)
};

class ConfigService {
    async getConfig(key: string) {
        log('getConfig', LogLevels.DEBUG, `Fetching config for key: ${key}`);
        const { data, error } = await configRepository.getValue(key);

        if (error) {
            log('getConfig', LogLevels.ERROR, `Error fetching config for ${key}`, error);
            throw error;
        }
        return typeof data.config_value === 'string' ? JSON.parse(data.config_value) : data.config_value;
    }

    async updateConfig(key: string, value: any) {
        log('updateConfig', LogLevels.DEBUG, `Updating config for key: ${key}`);

        const { error } = await configRepository.upsertValue(key, value);

        if (error) {
            log('updateConfig', LogLevels.ERROR, `Error upserting config for ${key}`, error);
            throw error;
        }

        log('updateConfig', LogLevels.DEBUG, `Successfully updated config for key: ${key}`);
        return true;
    }

    async getColumnConfig(){
        log('getColumnConfig', LogLevels.DEBUG, `Getting all column configurations`);
        const { data, error } = await wasteColumnsRepository.listActive();

        if (error) {
            log('getColumnConfig', LogLevels.ERROR, `Error getting column configurations`, error);
            throw error;
        }

        return data
    }

    async toggleFormConfig(colName: string){
        log('toggleFormConfig', LogLevels.DEBUG, `toggling the config for column: ` + colName);
        const { data, error } = await wasteColumnOperations.toggleFormField(colName);

        if (error) {
            log('toggleFormConfig', LogLevels.ERROR, `Error toggling the config for column: ` + colName, error);
            throw error;
        }

        return data
    }
}

export default new ConfigService();

import { supabaseAdmin } from "../config/supabase.js";
import type {WasteSubmission} from "../types/DTO/waste-dto.js";

const log = (method: string, level: 'INFO' | 'ERROR', message: string, data?: any) => {
    console.log(`[${new Date().toISOString()}] [DataManagementServices.${method}] [${level}] - ${message} ${data ? '| Data: ' + JSON.stringify(data) : ''}`);
};

class DataManagementServices {
    async getAllData() {
        log('getAllData', 'INFO', 'Fetching all approved data');
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .eq('status', 'Approved');
        if (error) {
            log('getAllData', 'ERROR', 'Error fetching data', error);
            throw error;
        }
        log('getAllData', 'INFO', 'Successfully fetched data', { count: data?.length });
        return data;
    }

    async addData(newData: WasteSubmission) {
        log('addData', 'INFO', 'Adding new data', newData);
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .insert([newData])
            .select();
        if (error) {
            log('addData', 'ERROR', 'Error inserting data', error);
            throw error;
        }
        log('addData', 'INFO', 'Successfully added data', { id: data[0].id });
        return data[0];
    }

    async updateData(id: string, updatedData: Partial<WasteSubmission>) {
        log('updateData', 'INFO', `Updating data for id: ${id}`, updatedData);
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .update(updatedData)
            .eq('id', id)
            .select();
        if (error) {
            log('updateData', 'ERROR', `Error updating data for id: ${id}`, error);
            throw error;
        }
        log('updateData', 'INFO', `Successfully updated data for id: ${id}`);
        return data ? data[0] : null;
    }

    async deleteData(id: string) {
        log('deleteData', 'INFO', `Deleting data for id: ${id}`);
        const { error } = await supabaseAdmin
            .from('waste_submissions')
            .delete()
            .eq('id', id);
        if (error) {
            log('deleteData', 'ERROR', `Error deleting data for id: ${id}`, error);
            throw error;
        }
        log('deleteData', 'INFO', `Successfully deleted data for id: ${id}`);
        return true;
    }
    async deleteMultipleData(ids: string[]) {
        log('deleteMultipleData', 'INFO', `Deleting data for ids: ${ids.join(', ')}`);
        const { error } = await supabaseAdmin
            .from('waste_submissions')
            .delete()
            .in('id', ids);
        if (error) {
            log('deleteMultipleData', 'ERROR', `Error deleting data for ids: ${ids.join(', ')}`, error);
            throw error;
        }
        log('deleteMultipleData', 'INFO', `Successfully deleted data for ids: ${ids.join(', ')}`);
        return true;
    }
}

export default new DataManagementServices();
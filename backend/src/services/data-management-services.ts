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

    async getSummaryByYear(year: string) {
        log('getSummaryByYear', 'INFO', `Generating summary for year: ${year}`);
        
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .eq('status', 'Approved')
            .gte('date', `${year}-01-01`)
            .lte('date', `${year}-12-31`);

        if (error) {
            log('getSummaryByYear', 'ERROR', 'Error fetching summary data', error);
            throw error;
        }

        // Aggregate by Month only
        const summary: Record<string, any> = {};

        data.forEach(entry => {
            const date = new Date(entry.date);
            const month = date.toLocaleString('default', { month: 'long' });
            const key = month; // Changed key to month only

            if (!summary[key]) {
                summary[key] = {
                    month,
                    monthIndex: date.getMonth(),
                    foodWaste: 0,
                    greenWaste: 0,
                    textileWaste: 0,
                    recyclables: 0,
                    wetWaste: 0,
                    dryWaste: 0,
                    wasteComposted: 0,
                    wasteToLandfill: 0,
                    // Specific fields for Tab 2
                    greenWasteOpenAir: 0,
                    foodWasteAnaerobic: 0,
                    foodWasteOpenAir: 0
                };
            }

            summary[key].foodWaste += (parseFloat(entry.food_waste_compost_open_air) || 0) + 
                                     (parseFloat(entry.food_waste_anaerobic_digestion) || 0);
            summary[key].greenWaste += (parseFloat(entry.green_waste_compost_open_air) || 0) + 
                                      (parseFloat(entry.dry_waste_landscape) || 0);
            summary[key].textileWaste += parseFloat(entry.textile_waste_recycled_reused) || 0;
            summary[key].recyclables += parseFloat(entry.waste_separated_collected) || 0;
            
            // New metrics
            summary[key].wetWaste += parseFloat(entry.wet_waste_mix) || 0;
            summary[key].dryWaste += parseFloat(entry.dry_waste_landscape) || 0;
            summary[key].wasteComposted += parseFloat(entry.waste_composted) || 0;
            summary[key].wasteToLandfill += parseFloat(entry.waste_to_landfill) || 0;

            // Tab 2 Specific fields
            summary[key].greenWasteOpenAir += parseFloat(entry.green_waste_compost_open_air) || 0;
            summary[key].foodWasteAnaerobic += parseFloat(entry.food_waste_anaerobic_digestion) || 0;
            summary[key].foodWasteOpenAir += parseFloat(entry.food_waste_compost_open_air) || 0;
        });

        // Convert to array and sort by month index
        return Object.values(summary).sort((a, b) => a.monthIndex - b.monthIndex);
    }
}

export default new DataManagementServices();
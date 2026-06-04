import { supabaseAdmin } from "../config/supabase.js";
import type {WasteSubmission} from "../types/DTO/waste-dto.js";

const log = (method: string, level: 'INFO' | 'ERROR', message: string, data?: any) => {
    console.log(`[${new Date().toISOString()}] [SubmissionServices.${method}] [${level}] - ${message} ${data ? '| Data: ' + JSON.stringify(data) : ''}`);
};

class SubmissionServices {

    async submitData(data: Omit<WasteSubmission, 'id' | 'date' | 'status' | 'reviewed_by'>) {
        log('submitData', 'INFO', 'Submitting data to database', data);

        const submissionWithMetadata = {
            ...data,
            date: new Date().toISOString().split('T')[0],
            status: 'Pending',
            reviewed_by: null
        };

        const { data: insertedData, error } = await supabaseAdmin
            .from('waste_submissions')
            .insert([submissionWithMetadata])
            .select();

        if (error) {
            log('submitData', 'ERROR', 'Error inserting data', error);
            throw error;
        }

        log('submitData', 'INFO', 'Successfully inserted data', { id: insertedData[0].id });
        return { success: true, id: insertedData[0].id };
    }

    async updateStatus(id: string, status: 'Approved' | 'Rejected') {
        log('updateStatus', 'INFO', `Updating status for id: ${id} to ${status}`);
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .update({ status: status })
            .eq('id', id)
            .select();

        if (error) {
            log('updateStatus', 'ERROR', `Error updating status for id: ${id}`, error);
            throw error;
        }

        log('updateStatus', 'INFO', `Successfully updated status for id: ${id}`);
        return data ? data[0] : null;
    }

    async getAllSubmissions() {
        log('getAllSubmissions', 'INFO', 'Fetching all pending submissions');
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .eq('status', 'Pending');
        if (error) {
            log('getAllSubmissions', 'ERROR', 'Error fetching submissions', error);
            throw error;
        }
        log('getAllSubmissions', 'INFO', 'Successfully fetched submissions', { count: data?.length });
        return data;
    }

    // getSubmissions(id: string) {
    //     log('getSubmissions', 'INFO', `Fetching submission with id: ${id}`);
    //     // ... (existing mock data implementation)
    //     const submissionList: WasteSubmission[] = [{
    //         id: "SUB_002",
    //         date: '2021-06-03',
    //         wet_waste_mix: 40,
    //         dry_waste_landscape: 5,
    //         food_waste_compost_open_air: 2,
    //         food_waste_anaerobic_digestion: 3,
    //         green_waste_compost_open_air: 1,
    //         textile_waste_recycled_reused: 0,
    //         waste_separated_collected: 21,
    //         used_cooking_oil: 1.5,
    //         aerobic_composting: 2,
    //         anaerobic_composting: 2,
    //         waste_composted: 5,
    //         waste_to_landfill: 16,
    //         main_disposal_method: 'Landfill',
    //         main_collection_area: 'Zone A',
    //         data_resource: 'Manual Entry',
    //         status: "Pending",
    //         reviewed_by: null,
    //         submitted_by: 'User_01',
    //     },
    //         {
    //             id: "SUB_003",
    //             date: '2026-06-03',
    //             wet_waste_mix: 10,
    //             dry_waste_landscape: 5,
    //             food_waste_compost_open_air: 2,
    //             food_waste_anaerobic_digestion: 3,
    //             green_waste_compost_open_air: 1,
    //             textile_waste_recycled_reused: 0,
    //             waste_separated_collected: 21,
    //             used_cooking_oil: 1.5,
    //             aerobic_composting: 2,
    //             anaerobic_composting: 2,
    //             waste_composted: 5,
    //             waste_to_landfill: 16,
    //             main_disposal_method: 'Landfill',
    //             main_collection_area: 'Zone A',
    //             data_resource: 'Manual Entry',
    //             status: "Pending",
    //             reviewed_by: null,
    //             submitted_by: 'User_01',
    //         }
    //     ];
    //
    //     let submission = submissionList.find(s => s.id === id);
    //
    //     log('getSubmissions', 'INFO', `Submission fetched successfully: ${submission ? 'Found' : 'Not Found'}`, { id });
    //     return submissionList[0];
    // }

    async getSubmissions(id: string) {
        log('getSubmissions', 'INFO', 'Fetching all pending submissions');
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .eq('id', id)
            .single();
        if (error) {
            log('getSubmissions', 'ERROR', 'Error fetching submissions', error);
            throw error;
        }
        log('getSubmissions', 'INFO', 'Successfully fetched submissions', { count: data?.length });
        return data;
    }
}

export default new SubmissionServices();
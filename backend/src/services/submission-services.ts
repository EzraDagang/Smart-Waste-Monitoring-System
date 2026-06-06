import { supabaseAdmin } from "../config/supabase.js";
import type {WasteSubmission} from "../types/DTO/waste-dto.js";
import AuditService from "./audit-service.js";

const log = (method: string, level: 'INFO' | 'ERROR', message: string, data?: any) => {
    console.log(`[${new Date().toISOString()}] [SubmissionServices.${method}] [${level}] - ${message} ${data ? '| Data: ' + JSON.stringify(data) : ''}`);
};

class SubmissionServices {

    async submitData(data: Omit<WasteSubmission, 'id' | 'status' | 'reviewed_by'> & { date?: string }, performedBy: string = 'System') {
        log('submitData', 'INFO', 'Submitting data to database', data);

        const submissionWithMetadata = {
            ...data,
            date: data.date || new Date().toISOString().split('T')[0],
            status: 'Pending',
            reviewed_by: null,
            submitted_by: performedBy // Ensure we use the performer's email
        };

        const { data: insertedData, error } = await supabaseAdmin
            .from('waste_submissions')
            .insert([submissionWithMetadata])
            .select();

        if (error) {
            log('submitData', 'ERROR', 'Error inserting data', error);
            throw error;
        }

        await AuditService.logAction({
            performed_by: performedBy,
            action_type: 'INSERT',
            record_id: insertedData[0].id
        });

        log('submitData', 'INFO', 'Successfully inserted data', { id: insertedData[0].id });
        return { success: true, id: insertedData[0].id };
    }

    async updateStatus(id: string, status: 'Approved' | 'Rejected', performedBy: string = 'System') {
        log('updateStatus', 'INFO', `Updating status for id: ${id} to ${status}`);
        
        // Fetch the target submission first to see if it's a batch
        const { data: targetData } = await supabaseAdmin
            .from('waste_submissions')
            .select('status, batch_id')
            .eq('id', id)
            .single();

        let query = supabaseAdmin.from('waste_submissions').update({ 
            status: status,
            reviewed_by: performedBy 
        });

        if (targetData?.batch_id) {
            log('updateStatus', 'INFO', `Applying status to entire batch: ${targetData.batch_id}`);
            query = query.eq('batch_id', targetData.batch_id);
        } else {
            query = query.eq('id', id);
        }

        const { data, error } = await query.select();

        if (error) {
            log('updateStatus', 'ERROR', `Error updating status for id: ${id}`, error);
            throw error;
        }

        await AuditService.logAction({
            performed_by: performedBy,
            action_type: 'UPDATE',
            record_id: id,
            old_data: { status: targetData.status },
            new_data: { status: status, reviewed_by: performedBy, is_batch: !!targetData.batch_id }
        });

        log('updateStatus', 'INFO', `Successfully updated status for id: ${id}`);
        return data ? data[0] : null;
    }

    async getBatchSubmissions(batchId: string) {
        log('getBatchSubmissions', 'INFO', `Fetching all submissions for batch: ${batchId}`);
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .eq('batch_id', batchId);
        
        if (error) {
            log('getBatchSubmissions', 'ERROR', `Error fetching batch: ${batchId}`, error);
            throw error;
        }
        return data;
    }

    async getAllSubmissions(submittedBy?: string) {
        log('getAllSubmissions', 'INFO', `Fetching all submissions ${submittedBy ? 'for ' + submittedBy : ''}`);
        let query = supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .order('date', { ascending: false });
        
        if (submittedBy) {
            query = query.eq('submitted_by', submittedBy);
        }

        const { data, error } = await query;
        if (error) {
            log('getAllSubmissions', 'ERROR', 'Error fetching submissions', error);
            throw error;
        }

        // Grouping logic for the list view
        const grouped: any[] = [];
        const seenBatches = new Set();

        data.forEach(item => {
            if (item.batch_id) {
                if (!seenBatches.has(item.batch_id)) {
                    seenBatches.add(item.batch_id);
                    // Add a summary record for the batch
                    grouped.push({
                        ...item,
                        is_batch: true,
                        record_count: data.filter(r => r.batch_id === item.batch_id).length
                    });
                }
            } else {
                grouped.push({ ...item, is_batch: false });
            }
        });

        log('getAllSubmissions', 'INFO', 'Successfully fetched and grouped submissions', { count: grouped.length });
        return grouped;
    }

    async getPendingSubmissions() {
        log('getPendingSubmissions', 'INFO', 'Fetching all pending submissions');
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .eq('status', 'Pending')
            .order('date', { ascending: false });

        if (error) {
            log('getPendingSubmissions', 'ERROR', 'Error fetching submissions', error);
            throw error;
        }

        const grouped: any[] = [];
        const seenBatches = new Set();

        data.forEach(item => {
            if (item.batch_id) {
                if (!seenBatches.has(item.batch_id)) {
                    seenBatches.add(item.batch_id);
                    grouped.push({
                        ...item,
                        is_batch: true,
                        record_count: data.filter(r => r.batch_id === item.batch_id).length
                    });
                }
            } else {
                grouped.push({ ...item, is_batch: false });
            }
        });

        log('getPendingSubmissions', 'INFO', 'Successfully fetched and grouped pending submissions', { count: grouped.length });
        return grouped;
    }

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
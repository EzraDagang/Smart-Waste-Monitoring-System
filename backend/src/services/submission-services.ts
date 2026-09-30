import { supabaseAdmin } from "../config/supabase.js";
import type {WasteSubmission} from "../types/DTO/waste-dto.js";
import AuditService from "./auditService.js";
import {LogLevels, logService} from "../utils/logger.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("SubmissionServices", method, level, message, data)
};

class SubmissionServices {

    async submitData(data: Omit<WasteSubmission, 'id' | 'status' | 'reviewed_by'> & { date?: string }, performedBy: string = 'System') {
        log('submitData', LogLevels.DEBUG, 'Submitting data to database', data);

        const submissionWithMetadata = {
            ...data,
            date: data.date || new Date().toISOString().split('T')[0],
            status: 'Pending',
            reviewed_by: null,
            submitted_by: performedBy
        };

        const { data: insertedData, error } = await supabaseAdmin
            .from('waste_submissions')
            .insert([submissionWithMetadata])
            .select();

        if (error) {
            log('submitData', LogLevels.ERROR, 'Error inserting data', error);
            throw error;
        }

        await AuditService.logAction({
            performed_by: performedBy,
            action_type: 'INSERT',
            record_id: insertedData[0].id
        });

        log('submitData', LogLevels.DEBUG, 'Successfully inserted data', { id: insertedData[0].id });
        return { success: true, id: insertedData[0].id };
    }

    async updateStatus(id: string, status: 'Approved' | 'Rejected', performedBy: string = 'System') {
        log('updateStatus', LogLevels.DEBUG, `Updating status for id: ${id} to ${status}`);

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
            log('updateStatus', LogLevels.DEBUG, `Applying status to entire batch: ${targetData.batch_id}`);
            query = query.eq('batch_id', targetData.batch_id);
        } else {
            query = query.eq('id', id);
        }

        const { data, error } = await query.select();

        if (error) {
            log('updateStatus', LogLevels.ERROR, `Error updating status for id: ${id}`, error);
            throw error;
        }

        await AuditService.logAction({
            performed_by: performedBy,
            action_type: 'UPDATE',
            record_id: id,
            old_data: { status: targetData?.status },
            new_data: { status: status, reviewed_by: performedBy, is_batch: !!targetData?.batch_id }
        });

        log('updateStatus', LogLevels.DEBUG, `Successfully updated status for id: ${id}`);
        return data ? data[0] : null;
    }

    async getBatchSubmissions(batchId: string) {
        log('getBatchSubmissions', LogLevels.DEBUG, `Fetching all submissions for batch: ${batchId}`);
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .eq('batch_id', batchId);

        if (error) {
            log('getBatchSubmissions', LogLevels.ERROR, `Error fetching batch: ${batchId}`, error);
            throw error;
        }
        return data;
    }

    async getAllSubmissions(submittedBy?: string) {
        log('getAllSubmissions', LogLevels.DEBUG, `Fetching all submissions ${submittedBy ? 'for ' + submittedBy : ''}`);
        let query = supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .order('date', { ascending: false });

        if (submittedBy) {
            query = query.eq('submitted_by', submittedBy);
        }

        const { data, error } = await query;
        if (error) {
            log('getAllSubmissions', LogLevels.ERROR, 'Error fetching submissions', error);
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

        log('getAllSubmissions', LogLevels.DEBUG, 'Successfully fetched and grouped submissions', { count: grouped.length });
        return grouped;
    }

    async getPendingSubmissions() {
        log('getPendingSubmissions', LogLevels.DEBUG, 'Fetching all pending submissions');
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .eq('status', 'Pending')
            .order('date', { ascending: false });

        if (error) {
            log('getPendingSubmissions', LogLevels.ERROR, 'Error fetching submissions', error);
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

        log('getPendingSubmissions', LogLevels.DEBUG, 'Successfully fetched and grouped pending submissions', { count: grouped.length });
        return grouped;
    }

    async getSubmissions(id: string) {
        log('getSubmissions', LogLevels.DEBUG, 'Fetching all pending submissions');
        const { data, error } = await supabaseAdmin
            .from('waste_submissions')
            .select('*')
            .eq('id', id)
            .single();
        if (error) {
            log('getSubmissions', LogLevels.ERROR, 'Error fetching submissions', error);
            throw error;
        }
        log('getSubmissions', LogLevels.DEBUG, 'Successfully fetched submissions', { count: data?.length });
        return data;
    }
}

export default new SubmissionServices();

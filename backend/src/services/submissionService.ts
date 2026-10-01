import { supabaseAdmin } from "../config/supabase.js";
import type {WasteSubmission} from "../types/DTO/waste-dto.js";
import AuditService from "./auditService.js";
import AIService from "./AIService.js";
import {LogLevels, logService} from "../utils/logger.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("SubmissionServices", method, level, message, data)
};

class SubmissionService {

    async submitData(data: (Omit<WasteSubmission, 'id' | 'status' | 'reviewed_by'> & { date?: string }) | (Omit<WasteSubmission, 'id' | 'status' | 'reviewed_by'> & { date?: string })[], performedBy: string = 'System') {
        const dataArray = Array.isArray(data) ? data : [data];

        const processedData = dataArray.map((item) => ({
            ...item,
            date: item.date || new Date().toISOString().split('T')[0],
            status: 'Pending',
            reviewed_by: null,
            submitted_by: performedBy
        }));

        log('submitData', LogLevels.DEBUG, 'Submitting data to database', processedData);

        const { data: insertedData, error } = await supabaseAdmin
            .from('waste_submissions')
            .insert(processedData)
            .select();

        if (error) {
            log('submitData', LogLevels.ERROR, 'Error inserting data', error);
            throw error;
        }

        const analyzationResult = await AIService.analyzeData(insertedData);
        insertedData.forEach(d => {
            const r = analyzationResult.find(a => a.id === d.id);
            if(r){
                d.is_anomaly = r.is_anomaly
                d.anomaly_reason = r.reasons
                if (r.is_anomaly) {
                    log('submitData', LogLevels.WARN, `Anomaly detected for record ${d.id}`, { reasons: r.reasons });
                }
            }
        })

        for (const d of insertedData) {
            const { error: updateAnomalyError } = await supabaseAdmin
                .from('waste_submissions')
                .update({ is_anomaly: d.is_anomaly, anomaly_reason: d.anomaly_reason })
                .eq('id', d.id);
            if (updateAnomalyError) {
                log('submitData', LogLevels.ERROR, 'Error updating anomaly data', updateAnomalyError);
                throw updateAnomalyError;
            }
        }

        const ids = insertedData.map(d => d.id);
        await AuditService.logAction({
            performed_by: performedBy,
            action_type: 'INSERT',
            record_id: ids
        });

        log('submitData', LogLevels.DEBUG, 'Successfully inserted data', { ids });
        return { success: true, ids };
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

export default new SubmissionService();

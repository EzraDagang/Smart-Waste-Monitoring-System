import { supabaseAdmin } from "../config/supabase.js";
import AuditService from "./auditService.js";
import type { SubmissionAnomaly, SubmissionAnomalyStatus } from "../types/DTO/submission-anomaly-dto.js";
import { LogLevels, logService } from "../utils/logger.js";
import { ApplicationError } from "../utils/applicationError.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("SubmissionAnomalyService", method, level, message, data);
};

class SubmissionAnomalyService {
    async insert(anomalyData: Partial<SubmissionAnomaly>) {
        log('insert', LogLevels.DEBUG, 'Inserting new anomaly', JSON.stringify(anomalyData));

        const { data, error } = await supabaseAdmin
            .from('submission_anomalies')
            .insert([anomalyData])
            .select()
            .single();

        if (error) {
            const appError = ApplicationError.fromCaughtError(error, "Unexpected error occurred when inserting anomaly");
            log('insert', LogLevels.ERROR, 'Error inserting anomaly', appError);
            throw appError;
        }

        log('insert', LogLevels.DEBUG, 'Successfully inserted anomaly', { id: data.id });
        return data;
    }

    async getAll() {
        log('getAll', LogLevels.DEBUG, 'Fetching all anomalies');

        const { data, error } = await supabaseAdmin
            .from('submission_anomalies')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            log('getAll', LogLevels.ERROR, 'Error fetching anomalies', error);
            throw error;
        }

        log('getAll', LogLevels.DEBUG, 'Successfully fetched anomalies', { count: data?.length });
        return data;
    }

    async getBySubmissionId(submissionId: string) {
        log('getBySubmissionId', LogLevels.DEBUG, `Fetching anomalies for submission: ${submissionId}`);

        const { data, error } = await supabaseAdmin
            .from('submission_anomalies')
            .select('*')
            .eq('submission_id', submissionId)
            .order('created_at', { ascending: false });

        if (error) {
            log('getBySubmissionId', LogLevels.ERROR, `Error fetching anomalies for submission: ${submissionId}`, error);
            throw error;
        }

        log('getBySubmissionId', LogLevels.DEBUG, `Successfully fetched anomalies for submission: ${submissionId}`, { count: data?.length });
        return data;
    }

    async update(id: number, updateData: Partial<SubmissionAnomaly>, performedBy: string = 'System') {
        log('update', LogLevels.DEBUG, `Updating anomaly for id: ${id}`, updateData);

        const { data: oldData } = await supabaseAdmin
            .from('submission_anomalies')
            .select('*')
            .eq('id', id)
            .single();

        const { data, error } = await supabaseAdmin
            .from('submission_anomalies')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) {
            log('update', LogLevels.ERROR, `Error updating anomaly for id: ${id}`, error);
            throw error;
        }

        const oldDataForAudit: any = {};
        const newDataForAudit: any = {};

        for (const key in updateData) {
            const typedKey = key as keyof SubmissionAnomaly;

            if (oldData && oldData[typedKey] !== updateData[typedKey]) {
                oldDataForAudit[typedKey] = oldData[typedKey];
                newDataForAudit[typedKey] = updateData[typedKey];
            }
        }

        if (Object.keys(oldDataForAudit).length > 0) {
            await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'UPDATE',
                record_id: id.toString(),
                old_data: oldDataForAudit,
                new_data: newDataForAudit
            });
        }

        log('update', LogLevels.DEBUG, `Successfully updated anomaly for id: ${id}`);
        return data;
    }

    async delete(id: number, performedBy: string = 'System') {
        log('delete', LogLevels.DEBUG, `Deleting anomaly for id: ${id}`);

        const { data: itemToDelete, error: fetchError } = await supabaseAdmin
            .from('submission_anomalies')
            .select('*')
            .eq('id', id)
            .single();

        if (fetchError || !itemToDelete) {
            log('delete', LogLevels.ERROR, `Error fetching anomaly to delete for id: ${id}`, fetchError);
            throw fetchError || new Error('Anomaly not found');
        }

        await AuditService.logAction({
            performed_by: performedBy,
            action_type: 'DELETE',
            record_id: id.toString()
        });

        const { error: deleteError } = await supabaseAdmin
            .from('submission_anomalies')
            .delete()
            .eq('id', id);

        if (deleteError) {
            log('delete', LogLevels.ERROR, `Error deleting anomaly for id: ${id}`, deleteError);
            throw deleteError;
        }

        log('delete', LogLevels.DEBUG, `Successfully deleted anomaly for id: ${id}`);
        return true;
    }
}

export default new SubmissionAnomalyService();

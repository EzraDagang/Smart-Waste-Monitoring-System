import { supabaseClient } from "../config/databaseConnection.js";
import type { SubmissionAnomaly} from "../types/submissionAnomaly.js";
import { LogLevels, logService } from "../utils/logger.js";
import { ApplicationError } from "../utils/applicationError.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("SubmissionAnomalyService", method, level, message, data);
};

class SubmissionAnomalyService {
    async insert(anomalyData: Partial<SubmissionAnomaly>) {
        log('insert', LogLevels.DEBUG, 'Inserting new anomaly', JSON.stringify(anomalyData));

        const { data, error } = await supabaseClient
            .from('submission_anomalies')
            .insert([anomalyData])
            .select()
            .single();

        if (error) {
            const appError = ApplicationError.fromCaughtError(error, "Unexpected error occurred when inserting anomaly");
            log('insert', LogLevels.ERROR, 'Error inserting anomaly', appError);
            throw appError;
        }
        if (!data) {
            const appError = new ApplicationError('INSERT_FAILED', 'No anomaly row returned after insert', 500);
            log('insert', LogLevels.ERROR, 'Error inserting anomaly', appError);
            throw appError;
        }

        log('insert', LogLevels.DEBUG, 'Successfully inserted anomaly', { id: data.id });
        return data;
    }

    async getAll() {
        log('getAll', LogLevels.DEBUG, 'Fetching all anomalies');

        const { data, error } = await supabaseClient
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

        const { data, error } = await supabaseClient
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

        const { data: oldData, error: fetchError } = await supabaseClient
            .from('submission_anomalies')
            .select('*')
            .eq('id', id)
            .single();

        if (fetchError || !oldData) {
            log('update', LogLevels.ERROR, `Error fetching anomaly for id: ${id}`, fetchError);
            throw fetchError || new Error('Anomaly not found');
        }

        const { data, error } = await supabaseClient
            .from('submission_anomalies')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) {
            log('update', LogLevels.ERROR, `Error updating anomaly for id: ${id}`, error);
            throw error;
        }
        if (!data) {
            const appError = new ApplicationError('UPDATE_FAILED', `No anomaly row returned after update for id: ${id}`, 500);
            log('update', LogLevels.ERROR, `Error updating anomaly for id: ${id}`, appError);
            throw appError;
        }

        log('update', LogLevels.DEBUG, `Successfully updated anomaly for id: ${id}`);
        return data;
    }

    async delete(id: number, performedBy: string = 'System') {
        log('delete', LogLevels.DEBUG, `Deleting anomaly for id: ${id}`);

        const { data: itemToDelete, error: fetchError } = await supabaseClient
            .from('submission_anomalies')
            .select('*')
            .eq('id', id)
            .single();

        if (fetchError || !itemToDelete) {
            log('delete', LogLevels.ERROR, `Error fetching anomaly to delete for id: ${id}`, fetchError);
            throw fetchError || new Error('Anomaly not found');
        }

        const { error: deleteError, count } = await supabaseClient
            .from('submission_anomalies')
            .delete({ count: 'exact' })
            .eq('id', id);

        if (deleteError) {
            log('delete', LogLevels.ERROR, `Error deleting anomaly for id: ${id}`, deleteError);
            throw deleteError;
        }
        if (count === 0) {
            const appError = new ApplicationError('NOT_FOUND', `Anomaly with id ${id} not deleted`, 404);
            log('delete', LogLevels.ERROR, `Error deleting anomaly for id: ${id}`, appError);
            throw appError;
        }

        log('delete', LogLevels.DEBUG, `Successfully deleted anomaly for id: ${id}`);
        return true;
    }
}

export default new SubmissionAnomalyService();

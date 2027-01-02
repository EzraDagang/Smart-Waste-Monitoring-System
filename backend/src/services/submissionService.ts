import * as wasteSubmissionsRepository from '../repositories/wasteSubmissionsRepository.js';
import { db } from "../config/databaseConnection.js";
import type {SubmissionDisplayItem, WasteSubmission} from "../types/wasteSubmission.js";
import AuditService from "./auditService.js";
import AIService from "./AIService.js";
import {LogLevels, logService} from "../utils/logger.js";
import submissionAnomalyService from "./submissionAnomalyService.js";
import type {SubmissionAnomaly} from "../types/submissionAnomaly.js";
import {type Filter} from "../utils/filter.js";
import type {PaginatedData} from "../utils/pagination.js";
import {ApplicationError} from "../utils/applicationError.js";
import {normalizeMainDisposalMethod} from "../utils/normalizeMainDisposalMethod.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("SubmissionServices", method, level, message, data)
};

class SubmissionService {

    async submitData(data: (Omit<WasteSubmission, 'id' | 'status' | 'reviewed_by'> & { date?: string }) | (Omit<WasteSubmission, 'id' | 'status' | 'reviewed_by'> & { date?: string })[], performedBy: string = 'System') {
        const dataArray = Array.isArray(data) ? data : [data];
        if (dataArray.length === 0) {
            throw new ApplicationError("VALIDATION_ERROR", 'Cannot submit an empty batch', 400);
        }

        const processedData = dataArray.map((item) => ({
            ...item,
            ...('main_disposal_method' in item
                ? { main_disposal_method: normalizeMainDisposalMethod(item.main_disposal_method) }
                : {}),
            date: item.date || new Date().toISOString().split('T')[0],
            status: 'Pending',
            reviewed_by: null,
            submitted_by: performedBy
        }));

        log('submitData', LogLevels.DEBUG, 'Submitting data to database', processedData);

        // Transaction: insert data + audit log atomically
        const insertedData = await db.transaction(async (tx) => {
            const inserted = await wasteSubmissionsRepository.insertPending(tx, processedData);

            if (!inserted || inserted.length === 0) {
                throw new Error("Unexpected error occurred when inserting data");
            }

            // 2. Insert audit log within the same transaction
            const ids = inserted.map((d: any) => d.id);
            await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'INSERT',
                record_id: ids
            }, tx);

            return inserted;
        });

        // AI analysis and anomaly inserts are intentionally OUTSIDE the transaction
        // The rows are already saved, so a failure here is logged and must not fail the request
        try {
            const analyzationResult = await AIService.analyzeData(insertedData);
            const anomalies: Partial<SubmissionAnomaly>[] = [];
            for (const d of insertedData) {
                const r = analyzationResult.find((a: any) => a.id === d.id);
                if (r && r.is_anomaly) {
                    (d as any).is_anomaly = true;
                    (d as any).anomaly_reason = r.anomalies.map((a: any) => a.reason).join(', ');
                    log('submitData', LogLevels.WARN, `Anomaly detected for record ${d.id}`, { anomalies: r.anomalies });

                    for (const anomaly of r.anomalies) {
                        anomalies.push({
                            submission_id: d.id,
                            column_name: anomaly.column ?? '',
                            status: 'ACTIVE',
                            reason: anomaly.reason
                        });
                    }
                }
            }
            await submissionAnomalyService.insertMany(anomalies);
        } catch (error) {
            log('submitData', LogLevels.ERROR, 'Anomaly detection failed; submission was saved', error);
        }

        const ids = insertedData.map(d => d.id);
        log('submitData', LogLevels.DEBUG, 'Successfully inserted data', { ids });
        return { success: true, ids };
    }

    async updateStatus(id: string, status: 'Approved' | 'Rejected', performedBy: string = 'System') {
        log('updateStatus', LogLevels.DEBUG, `Updating status for id: ${id} to ${status}`);

        // 1. Fetch target data (outside transaction)
        const { data: targetData, error: fetchError } = await wasteSubmissionsRepository.getStatus(id);

        if (fetchError) {
            log('updateStatus', LogLevels.ERROR, `Error fetching submission for id: ${id}`, fetchError);
            throw fetchError;
        }
        if (!targetData) {
            throw new ApplicationError('NOT_FOUND', `Submission with id ${id} not found`, 404);
        }

        // Transaction: update + audit log atomically
        const data = await db.transaction(async (tx) => {
            const updated = await wasteSubmissionsRepository.updateStatus(tx, id, targetData.batch_id, status, performedBy);

            if (!updated || updated.length === 0) {
                throw new Error(`Error updating status for id: ${id}`);
            }

            await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'UPDATE',
                record_id: targetData.batch_id || id,
                old_data: { Status: targetData?.status },
                new_data: { Status: status, "Reviewed By": performedBy}
            }, tx);

            return updated;
        });

        log('updateStatus', LogLevels.DEBUG, `Successfully updated status for id: ${id}`);
        return data ? data[0] : null;
    }

    async getBatchSubmissions(batchId: string) {
        log('getBatchSubmissions', LogLevels.DEBUG, `Fetching all submissions for batch: ${batchId}`);
        const { data, error } = await wasteSubmissionsRepository.getBatch(batchId);

        if (error) {
            log('getBatchSubmissions', LogLevels.ERROR, `Error fetching batch: ${batchId}`, error);
            throw error;
        }
        return data;
    }

    async getAllSubmissions(
        filters?: Filter[],
        submittedBy?: string
    ): Promise<PaginatedData<SubmissionDisplayItem>> {
        log('getAllSubmissions', LogLevels.DEBUG, `Fetching all submissions ${submittedBy ? 'for ' + submittedBy : ''}`);

        let records: WasteSubmission[];
        try {
            records = await wasteSubmissionsRepository.listForGrouping(filters, submittedBy);
        } catch (error) {
            log('getAllSubmissions', LogLevels.ERROR, 'Error fetching submissions', error);
            throw error;
        }

        // 4. Pre-calculate batch counts O(N) to avoid nested filtering inside loop
        const batchCounts = new Map<string, number>();
        records.forEach(item => {
            if (item.batch_id) {
                batchCounts.set(item.batch_id, (batchCounts.get(item.batch_id) || 0) + 1);
            }
        });

        // 5. Group and Deduplicate Batches
        const grouped: SubmissionDisplayItem[] = [];
        const seenBatches = new Set<string>();

        records.forEach(item => {
            if (item.batch_id) {
                if (!seenBatches.has(item.batch_id)) {
                    seenBatches.add(item.batch_id);
                    grouped.push({
                        ...item,
                        is_batch: true,
                        record_count: batchCounts.get(item.batch_id) || 1
                    });
                }
            } else {
                grouped.push({
                    ...item,
                    is_batch: false,
                });
            }
        });

        log('getAllSubmissions', LogLevels.DEBUG, 'Successfully fetched and grouped submissions', {
            count: grouped.length,
            total: grouped.length
        });
        const totalCount = grouped.length;
        return {
            data: grouped,
            total: totalCount || 0
        } as PaginatedData<SubmissionDisplayItem>;
    }

    async getPendingSubmissions() {
        log('getPendingSubmissions', LogLevels.DEBUG, 'Fetching all pending submissions');
        const { data, error } = await wasteSubmissionsRepository.getPending();

        if (error) {
            log('getPendingSubmissions', LogLevels.ERROR, 'Error fetching submissions', error);
            throw error;
        }

        const records = data ?? [];
        const grouped: any[] = [];
        const seenBatches = new Set();

        records.forEach(item => {
            if (item.batch_id) {
                if (!seenBatches.has(item.batch_id)) {
                    seenBatches.add(item.batch_id);
                    grouped.push({
                        ...item,
                        is_batch: true,
                        record_count: records.filter(r => r.batch_id === item.batch_id).length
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
        const { data, error } = await wasteSubmissionsRepository.getById(id);
        if (error) {
            log('getSubmissions', LogLevels.ERROR, 'Error fetching submissions', error);
            throw error;
        }
        log('getSubmissions', LogLevels.DEBUG, 'Successfully fetched submissions', { count: data?.length });
        return data;
    }
}

export default new SubmissionService();

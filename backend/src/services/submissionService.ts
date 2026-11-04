import { supabaseClient, db } from "../config/databaseConnection.js";
import { sql } from "drizzle-orm";
import type {SubmissionDisplayItem, WasteSubmission} from "../types/wasteSubmission.js";
import AuditService from "./auditService.js";
import AIService from "./AIService.js";
import {LogLevels, logService} from "../utils/logger.js";
import submissionAnomalyService from "./submissionAnomalyService.js";
import {applyFilters, type Filter} from "../utils/filter.js";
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
            // 1. Insert into waste_submissions (raw SQL — supports dynamic columns)
            const columns = [...new Set(processedData.flatMap(record => Object.keys(record)))];
            const columnList = columns.map(c => `"${c.replace(/"/g, '""')}"`).join(', ');

            const valueRows = processedData.map((record) => {
                const rowValues = columns.map(col => Object.hasOwn(record, col)
                    ? sql`${(record as Record<string, unknown>)[col]}`
                    : sql`DEFAULT`);
                return sql`(${sql.join(rowValues, sql`, `)})`;
            });

            const result = await tx.execute(sql`
                INSERT INTO waste_submissions (${sql.raw(columnList)})
                VALUES ${sql.join(valueRows, sql`, `)}
                RETURNING *
            `);

            const inserted = result as unknown as Record<string, any>[];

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
        const analyzationResult = await AIService.analyzeData(insertedData);
        for (const d of insertedData) {
            const r = analyzationResult.find((a: any) => a.id === d.id);
            if (r && r.is_anomaly) {
                (d as any).is_anomaly = true;
                (d as any).anomaly_reason = r.anomalies.map((a: any) => a.reason).join(', ');
                log('submitData', LogLevels.WARN, `Anomaly detected for record ${d.id}`, { anomalies: r.anomalies });

                for (const anomaly of r.anomalies) {
                    await submissionAnomalyService.insert({
                        submission_id: d.id,
                        column_name: anomaly.column,
                        status: 'ACTIVE',
                        reason: anomaly.reason
                    });
                }
            }
        }

        const ids = insertedData.map(d => d.id);
        log('submitData', LogLevels.DEBUG, 'Successfully inserted data', { ids });
        return { success: true, ids };
    }

    async updateStatus(id: string, status: 'Approved' | 'Rejected', performedBy: string = 'System') {
        log('updateStatus', LogLevels.DEBUG, `Updating status for id: ${id} to ${status}`);

        // 1. Fetch target data (outside transaction)
        const { data: targetData, error: fetchError } = await supabaseClient
            .from('waste_submissions')
            .select('status, batch_id')
            .eq('id', id)
            .single();

        if (fetchError) {
            log('updateStatus', LogLevels.ERROR, `Error fetching submission for id: ${id}`, fetchError);
            throw fetchError;
        }
        if (!targetData) {
            throw new ApplicationError('NOT_FOUND', `Submission with id ${id} not found`, 404);
        }

        // Transaction: update + audit log atomically
        const data = await db.transaction(async (tx) => {
            const whereClause = targetData?.batch_id
                ? sql`batch_id = ${targetData.batch_id}`
                : sql`id = ${id}`;

            const updateResult = await tx.execute(sql`
                UPDATE waste_submissions
                SET status = ${status}, reviewed_by = ${performedBy}
                WHERE ${whereClause}
                RETURNING *
            `);

            const updated = updateResult as unknown as Record<string, any>[];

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
        const { data, error } = await supabaseClient
            .from('waste_submissions')
            .select('*')
            .eq('batch_id', batchId);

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

        // 1. Build Base Query
        let query = supabaseClient
            .from('waste_submissions')
            .select('*', { count: 'exact' })
            .order('date', { ascending: false });

        if (submittedBy) {
            query = query.eq('submitted_by', submittedBy);
        }

        // Apply filters before reading bounded chunks so results beyond the
        // database's per-request limit are included in batch counts.
        query = applyFilters(query, filters, {
            exactFields: ['data_resource', 'status']
        });

        const chunkSize = 1000;
        const records: WasteSubmission[] = [];
        let rawTotal: number | null = null;
        for (let offset = 0; ; offset += chunkSize) {
            const { data, error, count } = await query.range(offset, offset + chunkSize - 1);
            if (error) {
                log('getAllSubmissions', LogLevels.ERROR, 'Error fetching submissions', error);
                throw error;
            }
            const chunk = (data as WasteSubmission[] | null) || [];
            records.push(...chunk);
            if (rawTotal === null && count != null) rawTotal = count;
            if (chunk.length === 0 || (rawTotal !== null && records.length >= rawTotal) || chunk.length < chunkSize) break;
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
        const { data, error } = await supabaseClient
            .from('waste_submissions')
            .select('*')
            .eq('status', 'Pending')
            .order('created_at', { ascending: false });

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
        const { data, error } = await supabaseClient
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

import * as wasteSubmissionsRepository from '../repositories/wasteSubmissionsRepository.js';
import * as wasteSubmissionsRecoveryRepository from '../repositories/wasteSubmissionsRecoveryRepository.js';
import * as auditLogsRepository from '../repositories/auditLogsRepository.js';
import * as wasteColumnOperations from '../db/operations/wasteColumnOperations.js';
import * as wasteColumnsRepository from '../repositories/wasteColumnsRepository.js';
import { db } from "../config/databaseConnection.js";
import { LogLevels, logService } from "../utils/logger.js";
import type { AuditLog, AuditLogInsert, AuditLogListResponse } from "../types/auditLog.js";
import {type Filter} from "../utils/filter.js";
import {type PaginatedData} from "../utils/pagination.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("AuditService", method, level, message, data)
};

const parseRecordIds = (recordId: string | null | undefined): string[] => {
    if (!recordId) return [];
    if (Array.isArray(recordId)) return recordId.map(String);
    const trimmed = recordId.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) return parsed.map(String);
        } catch {
            return [trimmed.replace(/[[\]"]/g, '')];
        }
    }
    return [trimmed];
};

class AuditService {
    async getLogs(page?: number, pageSize?: number, filters?: Filter[]): Promise<AuditLogListResponse> {
        log("getLogs", LogLevels.DEBUG, "Fetching audit logs", { filters, page, pageSize });
        const { data, error, count } = await auditLogsRepository.list(page, pageSize, filters);
        if (error) {
            log("getLogs", LogLevels.ERROR, "Error fetching audit logs", error);
            throw error;
        }

        log("getLogs", LogLevels.DEBUG, "Successfully fetched audit logs", { total: count });
        return { data, total: count || 0 } as PaginatedData<AuditLog>;
    }

    async logAction(entry: AuditLogInsert, tx?: Parameters<Parameters<typeof db.transaction>[0]>[0]): Promise<AuditLog> {
        log("logAction", LogLevels.DEBUG, "Logging audit action", { action_type: entry.action_type, performed_by: entry.performed_by });

        if(entry.action_type === "DELETE" || entry.action_type === "DROP COLUMN") {
            entry.status = "PENDING RESTORE"
        } else{
            entry.status = "INFO LOG";
        }

        const insertData = { ...entry };

        // Use Drizzle transaction if tx is provided, otherwise use supabaseClient
        if (tx) {
            const record = {
                performedBy: insertData.performed_by,
                actionType: insertData.action_type,
                recordId: Array.isArray(insertData.record_id) ? JSON.stringify(insertData.record_id) : insertData.record_id,
                oldData: insertData.old_data || null,
                newData: insertData.new_data || null,
                status: insertData.status || 'INFO LOG',
            };

            const [data] = await auditLogsRepository.insertInTransaction(tx, record);

            if (!data) {
                log("logAction", LogLevels.ERROR, "Error logging audit action", "Insert returned no data");
                throw new Error("Failed to log audit action");
            }

            log("logAction", LogLevels.INFO, "Successfully logged audit action", { action_type: entry.action_type });
            return data as unknown as AuditLog;
        }

        const { data, error } = await auditLogsRepository.insert(insertData);

        if (error) {
            log("logAction", LogLevels.ERROR, "Error logging audit action", error);
            throw error;
        }

        log("logAction", LogLevels.INFO, "Successfully logged audit action", { action_type: entry.action_type });
        return data;
    }

    async restoreRecords(ids: string[], logId: string, performedBy: string) {
        log("restoreRecords", LogLevels.DEBUG, "Starting record restoration", { ids, logId, performedBy });
        log("restoreRecords", LogLevels.INFO, `Restoring records: ${ids.join(', ')} (Audit Log: ${logId})`);

        // 1. Fetch items from recovery (outside transaction)
        const { data: itemsToRestore, error: fetchError } = await wasteSubmissionsRecoveryRepository.getByIds(ids);

        if (fetchError || !itemsToRestore || itemsToRestore.length === 0) {
            log("restoreRecords", LogLevels.ERROR, "Error fetching items from recovery table", fetchError);
            throw fetchError || new Error('Records not found in recovery');
        }

        const cleanedItemToRestore = itemsToRestore.map(({deleted_at, delete_log_id, ...rest}) => rest);

        // Transaction: insert into main + delete from recovery + update log + insert audit log atomically
        await db.transaction(async (tx) => {
            await wasteSubmissionsRepository.restore(tx, cleanedItemToRestore);

            // 3. Delete from recovery table (typed schema)
            await wasteSubmissionsRecoveryRepository.removeByIds(tx, ids);

            // 4. Update original audit log status to RESTORED
            await auditLogsRepository.setStatus(tx, logId, 'RESTORED');

            // 5. Insert new audit log for the RESTORE action
            await this.logAction({
                performed_by: performedBy,
                action_type: 'RESTORE',
                record_id: ids,
                old_data: null,
                new_data: null
            }, tx);
        });

        log("restoreRecords", LogLevels.INFO, "Successfully restored records", { ids, logId });
        return itemsToRestore;
    }

    async restoreColumn(columnLabel: string, logId: string, performedBy: string){
        log("restoreColumn", LogLevels.DEBUG, "Starting column restoration", { columnLabel, logId, performedBy });
        log("restoreColumn", LogLevels.INFO, `Restoring column: ${columnLabel} (Audit Log: ${logId})`);

        // 1. Fetch column (outside transaction)
        const { data: columnToRestore, error: fetchError } = await wasteColumnsRepository.getByLabel(columnLabel);

        if (fetchError) {
            log("restoreColumn", LogLevels.ERROR, "Error fetching column from waste_columns", fetchError);
            throw fetchError;
        }

        if (columnToRestore.is_active){
            log("restoreColumn", LogLevels.ERROR, `The column "${columnLabel}" is already active`);
        }

        // Transaction: update column + update log + insert audit log atomically
        await db.transaction(async (tx) => {
            // 2. Reactivate the column
            await wasteColumnsRepository.restore(tx, columnLabel);

            // 3. Update original audit log status to RESTORED
            await auditLogsRepository.setStatus(tx, logId, 'RESTORED');

            // 4. Insert new audit log for the RESTORE action
            await this.logAction({
                performed_by: performedBy,
                action_type: 'RESTORE',
                record_id: columnLabel,
                old_data: null,
                new_data: null,
            }, tx);
        });

        log("restoreColumn", LogLevels.INFO, "Successfully restored column", { columnLabel, logId });
    }

    async deleteRecordsPermanently(logId: string): Promise<void> {
        log("deleteRecordsPermanently", LogLevels.DEBUG, "Starting permanent record deletion", { logId });

        // 1. Fetch audit log (outside transaction)
        const { data: logEntry, error } = await auditLogsRepository.getById(logId);

        if (error) {
            log("deleteRecordsPermanently", LogLevels.ERROR, `Error fetching audit log ${logId}`, error);
            throw error
        }

        const ids = parseRecordIds(logEntry.record_id);
        log("deleteRecordsPermanently", LogLevels.INFO, "Extracted record ids", { logId, ids });

        // Transaction: delete recovery records + update audit log atomically
        await db.transaction(async (tx) => {
            await wasteSubmissionsRecoveryRepository.removeByIds(tx, ids);

            await auditLogsRepository.setStatus(tx, logId, 'EXPIRED');
        });

        log("deleteRecordsPermanently", LogLevels.INFO, "Successfully deleted records permanently", { logId });
    }

    async deleteColumnPermanently(logId: string): Promise<void> {
        log("deleteColumnPermanently", LogLevels.DEBUG, "Starting permanent column deletion", { logId });

        // 1. Fetch audit log (outside transaction)
        const { data: logEntry, error } = await auditLogsRepository.getById(logId);

        if (error) {
            log("deleteColumnPermanently", LogLevels.ERROR, `Error fetching audit log ${logId}`, error);
            throw error
        }

        const columnLabel = logEntry.record_id;
        log("deleteColumnPermanently", LogLevels.INFO, `Deleting column permanently: ${columnLabel} (Audit Log: ${logId})`);

        // 2. Fetch column name (outside transaction)
        const { data: columnToDelete, error: fetchError } = await wasteColumnsRepository.getNameByLabel(columnLabel);

        if (fetchError) {
            log("deleteColumnPermanently", LogLevels.ERROR, "Error fetching column from waste_columns", fetchError);
            throw fetchError;
        }

        // Transaction: drop column RPC + update audit log atomically
        await db.transaction(async (tx) => {
            await wasteColumnOperations.dropColumn(tx, columnToDelete.column_name);

            await auditLogsRepository.setStatus(tx, logId, 'EXPIRED');
        });

        log("deleteColumnPermanently", LogLevels.INFO, "Successfully deleted column permanently", { columnLabel, logId });
    }
}

export default new AuditService();

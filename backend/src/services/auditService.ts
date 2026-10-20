import { supabaseClient, db } from "../config/databaseConnection.js";
import { auditLogs } from "../db/schema.js";
import { LogLevels, logService } from "../utils/logger.js";
import type { AuditLog, AuditLogFilter, AuditLogInsert, AuditLogListResponse } from "../types/auditLog.js";
import {validate} from 'uuid';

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
    async getLogs(page?: number, pageSize?: number, filters?: AuditLogFilter[]): Promise<AuditLogListResponse> {
        let query = supabaseClient
            .from('audit_logs')
            .select('*', { count: 'exact' })
            .order('created_at', { ascending: false });

        log("getLogs", LogLevels.DEBUG, "Fetching audit logs", { filters, page, pageSize });

        if (filters && filters.length > 0) {
            filters.forEach(f => {
                if (!f.field || !f.value) return;

                if (f.field === 'action_type' || f.field === "status" || f.field === "id") {
                    query = query.eq(f.field, f.value);
                } else if (f.field === 'performed_by') {
                    query = query.ilike('performed_by', `%${f.value}%`);
                } else if (f.field === 'date') {
                    if (f.operator === '>') query = query.gt('created_at', `${f.value}T23:59:59`);
                    else if (f.operator === '<') query = query.lt('created_at', `${f.value}T00:00:00`);
                    else query = query.gte('created_at', `${f.value}T00:00:00`).lte('created_at', `${f.value}T23:59:59`);
                } else {
                    query = query.ilike(f.field, `%${f.value}%`);
                }
            });
        }

        if (page !== undefined && pageSize !== undefined) {
            const from = (page - 1) * pageSize;
            const to = from + pageSize - 1;
            query = query.range(from, to);
        }

        const { data, error, count } = await query;
        if (error) {
            log("getLogs", LogLevels.ERROR, "Error fetching audit logs", error);
            throw error;
        }

        log("getLogs", LogLevels.DEBUG, "Successfully fetched audit logs", { total: count });
        return { data, total: count || 0 };
    }

    async logAction(entry: AuditLogInsert, tx?: any): Promise<AuditLog> {
        log("logAction", LogLevels.DEBUG, "Logging audit action", { action_type: entry.action_type, performed_by: entry.performed_by });

        if(entry.action_type === "DELETE" || entry.action_type === "DROP COLUMN") {
            entry.status = "PENDING RESTORE"
        } else{
            entry.status = "INFO LOG";
        }

        const insertData = { ...entry };
        if (validate(insertData.id)) delete insertData.id;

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

            const [data] = await tx.insert(auditLogs).values(record).returning();

            if (!data) {
                log("logAction", LogLevels.ERROR, "Error logging audit action", "Insert returned no data");
                throw new Error("Failed to log audit action");
            }

            log("logAction", LogLevels.INFO, "Successfully logged audit action", { action_type: entry.action_type });
            return data as AuditLog;
        }

        const { data, error } = await supabaseClient
            .from('audit_logs')
            .insert([insertData])
            .select()
            .single()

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

        const { data: itemsToRestore, error: fetchError } = await supabaseClient
            .from('waste_submissions_recovery')
            .select('*')
            .in('id', ids);

        if (fetchError || !itemsToRestore || itemsToRestore.length === 0) {
            log("restoreRecords", LogLevels.ERROR, "Error fetching items from recovery table", fetchError);
            throw fetchError || new Error('Records not found in recovery');
        }

        const cleanedItemToRestore = itemsToRestore.map(({deleted_at, delete_log_id, ...rest}) => rest)
        const { error: insertError } = await supabaseClient
            .from('waste_submissions')
            .insert(cleanedItemToRestore);

        if (insertError) {
            log("restoreRecords", LogLevels.ERROR, "Error restoring records to main table", insertError);
            throw insertError;
        }

        const { error: deleteError } = await supabaseClient
            .from('waste_submissions_recovery')
            .delete()
            .in('id', ids);

        if (deleteError) {
            log("restoreRecords", LogLevels.ERROR, "Error deleting records from recovery table", deleteError);
            throw deleteError;
        }

        const { error: updateError } = await supabaseClient
            .from('audit_logs')
            .update({status: 'RESTORED'})
            .eq('id', logId);

        if (updateError) {
            log("restoreRecords", LogLevels.ERROR, `Error updating audit log ${logId}`, updateError);
            throw updateError;
        }

        await this.logAction({
            performed_by: performedBy,
            action_type: 'RESTORE',
            record_id: ids,
            old_data: null,
            new_data: null
        });

        log("restoreRecords", LogLevels.INFO, "Successfully restored records", { ids, logId });
        return itemsToRestore;
    }

    async restoreColumn(columnLabel: string, logId: string, performedBy: string){
        log("restoreColumn", LogLevels.DEBUG, "Starting column restoration", { columnLabel, logId, performedBy });
        log("restoreColumn", LogLevels.INFO, `Restoring column: ${columnLabel} (Audit Log: ${logId})`);

        const { data: columnToRestore, error: fetchError } = await supabaseClient
            .from('waste_columns')
            .select('*')
            .eq('label', columnLabel)
            .single();

        if (fetchError) {
            log("restoreColumn", LogLevels.ERROR, "Error fetching column from waste_columns", fetchError);
            throw fetchError;
        }

        if (columnToRestore.is_active){
            log("restoreColumn", LogLevels.ERROR, `The column "${columnLabel}" is already active`);
        }

        const { error: updateColumnError } = await supabaseClient
            .from('waste_columns')
            .update({
                is_active: true,
                deactivated_at: null
            })
            .eq('label', columnLabel)

        if (updateColumnError) {
            log("restoreColumn", LogLevels.ERROR, "Error updating the column config", updateColumnError);
            throw updateColumnError;
        }

        const { error: updateLogError } = await supabaseClient
            .from('audit_logs')
            .update({
                status: "RESTORED"
            })
            .eq('id', logId);

        if (updateLogError) {
            log("restoreColumn", LogLevels.ERROR, "Error updating log status", updateLogError);
            throw updateLogError;
        }

        await this.logAction({
            performed_by: performedBy,
            action_type: 'RESTORE',
            record_id: columnLabel,
            old_data: null,
            new_data: null,
        });

        log("restoreColumn", LogLevels.INFO, "Successfully restored column", { columnLabel, logId });
    }

    async deleteRecordsPermanently(logId: string): Promise<void> {
        log("deleteRecordsPermanently", LogLevels.DEBUG, "Starting permanent record deletion", { logId });

        const { data: logEntry, error } = await supabaseClient
            .from("audit_logs")
            .select()
            .eq("id", logId)
            .single()

        if (error) {
            log("deleteRecordsPermanently", LogLevels.ERROR, `Error fetching audit log ${logId}`, error);
            throw error
        }

        const ids = parseRecordIds(logEntry.record_id);
        log("deleteRecordsPermanently", LogLevels.INFO, "Extracted record ids", { logId, ids });

        const { data: deletedData, error: deleteError } = await supabaseClient
            .from("waste_submissions_recovery")
            .delete()
            .in("id", ids)
            .select()

        if (deleteError) {
            log("deleteRecordsPermanently", LogLevels.ERROR, "Error deleting records from recovery table", deleteError);
            throw deleteError;
        }

        const { error: updateError } = await supabaseClient
            .from("audit_logs")
            .update({ status: "EXPIRED" })
            .eq("id", logId);

        if (updateError) {
            log("deleteRecordsPermanently", LogLevels.ERROR, `Error updating audit log ${logId}`, updateError);
            throw updateError;
        }

        log("deleteRecordsPermanently", LogLevels.INFO, "Successfully deleted records permanently", { logId, deletedCount: deletedData.length });
    }

    async deleteColumnPermanently(logId: string): Promise<void> {
        log("deleteColumnPermanently", LogLevels.DEBUG, "Starting permanent column deletion", { logId });

        const { data: logEntry, error } = await supabaseClient
            .from("audit_logs")
            .select()
            .eq("id", logId)
            .single()

        if (error) {
            log("deleteColumnPermanently", LogLevels.ERROR, `Error fetching audit log ${logId}`, error);
            throw error
        }

        const columnLabel = logEntry.record_id;
        log("deleteColumnPermanently", LogLevels.INFO, `Deleting column permanently: ${columnLabel} (Audit Log: ${logId})`);

        const { data: columnToDelete, error: fetchError } = await supabaseClient
            .from("waste_columns")
            .select("column_name")
            .eq("label", columnLabel)
            .single()

        if (fetchError) {
            log("deleteColumnPermanently", LogLevels.ERROR, "Error fetching column from waste_columns", fetchError);
            throw fetchError;
        }

        const { error: dropError } = await supabaseClient.rpc("drop_allowed_waste_data_column", {
            col_name: columnToDelete.column_name,
        })

        if (dropError) {
            log("deleteColumnPermanently", LogLevels.ERROR, `Error dropping column ${columnToDelete.column_name}`, dropError);
            throw dropError;
        }

        const { error: updateError } = await supabaseClient
            .from("audit_logs")
            .update({ status: "EXPIRED" })
            .eq("id", logId);

        if (updateError) {
            log("deleteColumnPermanently", LogLevels.ERROR, `Error updating audit log ${logId}`, updateError);
            throw updateError;
        }

        log("deleteColumnPermanently", LogLevels.INFO, "Successfully deleted column permanently", { columnLabel, logId });
    }
}

export default new AuditService();

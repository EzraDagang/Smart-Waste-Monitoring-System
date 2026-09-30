import { supabaseAdmin } from "../config/supabase.js";
import { LogLevels, logService } from "../utils/logger.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("AuditService", method, level, message, data)
};

export interface AuditLogEntry {
    performed_by: string;
    action_type: 'INSERT' | 'UPDATE' | 'DELETE' | 'ADD COLUMN' | 'DROP COLUMN' | 'RESTORE';
    record_id?: string | string[];
    old_data?: any;
    new_data?: any;
    status?: "INFO LOG" | "RESTORED" | "EXPIRED" | "PENDING RESTORE";
}

class AuditService {
    async getLogs(page?: number, pageSize?: number, filters?: { field: string, operator: string, value: any }[]) {
        let query = supabaseAdmin
            .from('audit_logs')
            .select('*', { count: 'exact' })
            .order('created_at', { ascending: false });

        log("getLogs", LogLevels.DEBUG, "Fetching audit logs", { filters, page, pageSize });

        if (filters && filters.length > 0) {
            filters.forEach(f => {
                if (!f.field || !f.value) return;

                if (f.field === 'action_type' || f.field === "status") {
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

    async logAction(entry: AuditLogEntry) {
        if(entry.action_type === "DELETE" || entry.action_type === "DROP COLUMN") {
            entry.status = "PENDING RESTORE"
        } else{
            entry.status = "INFO LOG";
        }

        const { data, error } = await supabaseAdmin
            .from('audit_logs')
            .insert([entry])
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
        log("restoreRecords", LogLevels.INFO, `Restoring records: ${ids.join(', ')} (Audit Log: ${logId})`);

        const { data: itemsToRestore, error: fetchError } = await supabaseAdmin
            .from('waste_submissions_recovery')
            .select('*')
            .in('id', ids);

        if (fetchError || !itemsToRestore || itemsToRestore.length === 0) {
            log("restoreRecords", LogLevels.ERROR, "Error fetching items from recovery table", fetchError);
            throw fetchError || new Error('Records not found in recovery');
        }

        const cleanedItemToRestore = itemsToRestore.map(({deleted_at, delete_log_id, ...rest}) => rest)
        const { error: insertError } = await supabaseAdmin
            .from('waste_submissions')
            .insert(cleanedItemToRestore);

        if (insertError) {
            log("restoreRecords", LogLevels.ERROR, "Error restoring records to main table", insertError);
            throw insertError;
        }

        const { error: deleteError } = await supabaseAdmin
            .from('waste_submissions_recovery')
            .delete()
            .in('id', ids);

        if (deleteError) {
            log("restoreRecords", LogLevels.ERROR, "Error deleting records from recovery table", deleteError);
            throw deleteError;
        }

        const { error: updateError } = await supabaseAdmin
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
        log("restoreColumn", LogLevels.INFO, `Restoring column: ${columnLabel} (Audit Log: ${logId})`);

        const { data: columnToRestore, error: fetchError } = await supabaseAdmin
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

        const { error: updateColumnError } = await supabaseAdmin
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

        const { error: updateLogError } = await supabaseAdmin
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
}

export default new AuditService();

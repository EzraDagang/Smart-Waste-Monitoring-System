import { supabaseAdmin } from "../config/supabase.js";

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
        console.log("filters: " + JSON.stringify(filters, null, 2))
        console.log("page: " + page)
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
        if (error) throw error;
        return { data, total: count || 0 };
    }

    async logAction(entry: AuditLogEntry) {
        if(entry.action_type === "DELETE" || entry.action_type === "DROP COLUMN") {
            entry.status = "PENDING RESTORE"
        } else{
            entry.status = "INFO LOG";
        }

        const {data,  error } = await supabaseAdmin
            .from('audit_logs')
            .insert([entry])
            .select()
            .single()
        if (error) {
            console.error('Error logging audit action:', error);
            throw error;
        }

        return data;
    }

    async restoreRecords(ids: string[], logId: string, performedBy: string) {
        console.log(`[AuditService.restoreRecords] Restoring records: ${ids.join(', ')} (Audit Log: ${logId})`);

        // 1. Fetch items from recovery table
        const { data: itemsToRestore, error: fetchError } = await supabaseAdmin
            .from('waste_submissions_recovery')
            .select('*')
            .in('id', ids);

        if (fetchError || !itemsToRestore || itemsToRestore.length === 0) {
            console.error('[AuditService.restoreRecords] Error fetching items from recovery table:', fetchError);
            throw fetchError || new Error('Records not found in recovery');
        }

        // 2. Insert into original table

        const cleanedItemToRestore = itemsToRestore.map(({deleted_at, delete_log_id, ...rest}) => rest)
        const { error: insertError } = await supabaseAdmin
            .from('waste_submissions')
            .insert(cleanedItemToRestore);

        if (insertError) {
            console.error('[AuditService.restoreRecords] Error restoring records to main table:', insertError);
            throw insertError;
        }

        // 3. Delete from recovery table
        const { error: deleteError } = await supabaseAdmin
            .from('waste_submissions_recovery')
            .delete()
            .in('id', ids);

        if (deleteError) {
            console.error('[AuditService.restoreRecords] Error deleting records from recovery table:', deleteError);
            throw deleteError;
        }

        // 4. Mark the original audit log as restored
        const { error: updateError } = await supabaseAdmin
            .from('audit_logs')
            .update({status: 'RESTORED'})
            .eq('id', logId);

        if (updateError) {
            console.error(`[AuditService.restoreRecords] Error updating audit log ${logId}:`, updateError);
            throw updateError;
        }

        // 5. Log the restore action
        await this.logAction({
            performed_by: performedBy,
            action_type: 'RESTORE',
            record_id: ids,
            old_data: null,
            new_data: null
        });

        return itemsToRestore;
    }

    async restoreColumn(columnLabel: string, logId: string, performedBy: string){
        console.log(`[AuditService.restoreColumn] Restoring column: ${columnLabel} (Audit Log: ${logId})`);

        const { data: columnToRestore, error: fetchError } = await supabaseAdmin
            .from('waste_columns')
            .select('*')
            .eq('label', columnLabel)
            .single();

        if (fetchError) {
            console.error('[AuditService.restoreRecords] Error fetching items from recovery table:', fetchError);
            throw fetchError;
        }

        if (columnToRestore.is_active){
            console.error(`[AuditService.restoreRecords] the column \"${columnLabel}\" is active`)
        }

        // 2. Update column config
        const { error: updateColumnError } = await supabaseAdmin
            .from('waste_columns')
            .update({
                is_active: true,
                deactivated_at: null
            })
            .eq('label', columnLabel)

        if (updateColumnError) {
            console.error('[AuditService.restoreRecords] Error updating the column config:', updateColumnError);
            throw updateColumnError;
        }

        // 3. update log status
        const { error: updateLogError } = await supabaseAdmin
            .from('audit_logs')
            .update({
                status: "RESTORED"
            })
            .eq('id', logId);

        if (updateLogError) {
            console.error('[AuditService.restoreRecords] Error updating log status:', updateLogError);
            throw updateLogError;
        }

        // 5. Log the restore action
        await this.logAction({
            performed_by: performedBy,
            action_type: 'RESTORE',
            record_id: columnLabel,
            old_data: null,
            new_data: null,
        });
    }
}

export default new AuditService();
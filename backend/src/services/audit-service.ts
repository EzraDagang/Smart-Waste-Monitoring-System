import { supabaseAdmin } from "../config/supabase.js";

interface AuditLogEntry {
    performed_by: string;
    action_type: 'INSERT' | 'UPDATE' | 'DELETE' | 'ADD_COLUMN' | 'DROP_COLUMN' | 'RESTORE';
    record_id?: string | string[];
    old_data?: any;
    new_data?: any;
}

class AuditService {
    async getLogs(page?: number, pageSize?: number, filters?: { field: string, operator: string, value: any }[]) {
        let query = supabaseAdmin
            .from('audit_logs')
            .select('*', { count: 'exact' })
            .order('created_at', { ascending: false });

        if (filters && filters.length > 0) {
            filters.forEach(f => {
                if (!f.field || !f.value) return;
                
                // For audit logs, handle action_type, performed_by, and date
                if (f.field === 'action_type') {
                    query = query.eq('action_type', f.value);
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
        const { error } = await supabaseAdmin
            .from('audit_logs')
            .insert([entry]);

        if (error) {
            console.error('Error logging audit action:', error);
            throw error;
        }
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
        const { error: insertError } = await supabaseAdmin
            .from('waste_submissions')
            .insert(itemsToRestore);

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
            .update({ old_data: { restore: true } })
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

    async addColumn(columnName: string, columnType: string, performedBy: string) {
        // 1. Perform DDL (Requires raw SQL or RPC)
        const { error: ddlError } = await supabaseAdmin.rpc('execute_sql', {
            sql: `ALTER TABLE waste_submissions ADD COLUMN ${columnName} ${columnType};`
        });

        if (ddlError) throw ddlError;

        // 2. Log Action
        await this.logAction({
            performed_by: performedBy,
            action_type: 'ADD_COLUMN',
            new_data: { column_name: columnName, column_type: columnType }
        });
    }

    async dropColumn(columnName: string, performedBy: string) {
        // 1. Transfer data to recovery table (Example logic)
        // Note: Needs a corresponding waste_submissions_recovery table
        
        // 2. Perform DDL
        const { error: ddlError } = await supabaseAdmin.rpc('execute_sql', {
            sql: `ALTER TABLE waste_submissions DROP COLUMN ${columnName};`
        });

        if (ddlError) throw ddlError;

        // 3. Log Action
        await this.logAction({
            performed_by: performedBy,
            action_type: 'DROP_COLUMN',
            old_data: { column_name: columnName }
        });
    }
}

export default new AuditService();

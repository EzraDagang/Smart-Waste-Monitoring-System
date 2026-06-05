import { supabaseAdmin } from "../config/supabase.js";

interface AuditLogEntry {
    performed_by: string;
    action_type: 'INSERT' | 'UPDATE' | 'DELETE' | 'ADD_COLUMN' | 'DROP_COLUMN';
    record_id?: string | string[];
    old_data?: any;
    new_data?: any;
}

class AuditService {
    async getLogs() {
        const { data, error } = await supabaseAdmin
            .from('audit_logs')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;
        return data;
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

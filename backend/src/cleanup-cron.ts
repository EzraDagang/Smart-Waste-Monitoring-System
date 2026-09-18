import cron from 'node-cron';
import { supabaseAdmin } from './config/supabase.js';

export const setupCleanupCron = () => {
    // Schedule to run every day at midnight
    cron.schedule('* * * * *', async () => {
        console.log(`[${new Date().toISOString()}] Starting daily cleanup of recovery data...`);
        
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const {data: deletedRows, error: dataRecoveryError } = await supabaseAdmin
            .from('waste_submissions_recovery')
            .delete()
            .lt('deleted_at', thirtyDaysAgo.toISOString())
            .select();

        if (dataRecoveryError) {
            console.error(`[${new Date().toISOString()}] Error cleaning up recovery data:`, dataRecoveryError);
        } else {
            console.log(`[${new Date().toISOString()}] Cleanup of recovery data complete. count: ${deletedRows.length} ${deletedRows.length>0 ? `data: + ${JSON.stringify(deletedRows)}` : ''}`);
        }

        const {data : deactivatedColumn, error: deactivatedColumnQueryError} = await supabaseAdmin
            .from("waste_columns")
            .select("column_name")
            .eq('is_active', false)
            .lt('deactivated_at', thirtyDaysAgo.toISOString())

        if(deactivatedColumnQueryError) {
            console.error(`[${new Date().toISOString()}] Fail to query delete columns: `, deactivatedColumn);
        }
        if(deactivatedColumn) {
            const columnNames = deactivatedColumn.map(item => item.column_name)

            console.log(`[${new Date().toISOString()}] Columns to be removed: ${columnNames}`);

            columnNames.map(async (colName) => {
                const {error: columnDeletionError} = await supabaseAdmin.rpc("drop_allowed_waste_data_column", {
                    col_name: colName,
                })

                if (columnDeletionError) {
                    console.error(`[${new Date().toISOString()}] Error cleaning up deactivated column: `, colName, ' Error: ' ,columnDeletionError);
                } else {
                    console.log(`[${new Date().toISOString()}] Column deleted permanently: `, colName);
                }
            })
        }
    });
};


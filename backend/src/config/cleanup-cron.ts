import cron from 'node-cron';
import { supabaseAdmin } from './supabase.js';

export const setupCleanupCron = () => {
    // Schedule to run every day at midnight
    cron.schedule('0 0 * * *', async () => {
    // cron.schedule('*/10 * * * * *', async () => {
        console.log(`[${new Date().toISOString()}] Starting daily cleanup of recovery data...`);
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        await cleanupRecords(thirtyDaysAgo);
        await cleanupColumn(thirtyDaysAgo)

    });
};

const cleanupRecords = async (thirtyDaysAgo: Date) =>{
    const {data: deletedRows, error: dataRecoveryError } = await supabaseAdmin
        .from('waste_submissions_recovery')
        .delete()
        .lt('deleted_at', thirtyDaysAgo.toISOString())
        .select();

    if (dataRecoveryError) {
        console.error(`[${new Date().toISOString()}] Error cleaning up recovery data:`, dataRecoveryError);
    } else {
        console.log(`[${new Date().toISOString()}] Cleanup of recovery data complete. count: ${deletedRows.length} ${deletedRows.length>0 ? `data: ${JSON.stringify(deletedRows, null, 2)}` : ''}`);
    }
    //Update Log Status
    const ids = deletedRows ? deletedRows.map( data => data.delete_log_id) : []
    const {data: updatedLogs, error: logUpdateError} = await supabaseAdmin
        .from('audit_logs')
        .update({status: 'EXPIRED'})
        .in("id", ids)
        .select()

    if (logUpdateError) {
        console.error(`[${new Date().toISOString()}] Error updating log status:`, logUpdateError);
    } else {
        console.log(`[${new Date().toISOString()}] Log updated successfully. count: ${updatedLogs.length} ${updatedLogs.length>0 ? `data: ${JSON.stringify(updatedLogs, null, 2)}` : ''}`);
    }
}

const cleanupColumn = async (thirtyDaysAgo: Date) => {
    const {data : deactivatedColumn, error: deactivatedColumnQueryError} = await supabaseAdmin
        .from("waste_columns")
        .select("column_name, label")
        .eq('is_active', false)
        .lt('deactivated_at', thirtyDaysAgo.toISOString())

    if(deactivatedColumnQueryError) {
        console.error(`[${new Date().toISOString()}] Fail to query delete columns: `, deactivatedColumn);
    }
    if(deactivatedColumn) {
        const columnNames = deactivatedColumn.map(item => item.column_name)

        console.log(`[${new Date().toISOString()}] Columns to be removed: ${columnNames}`);

        //Update Log Status
        const labels = deactivatedColumn ? deactivatedColumn.map( data => data.label) : []
        const {data: updatedLogs, error: logUpdateError} = await supabaseAdmin
            .from('audit_logs')
            .update({status: 'EXPIRED'})
            .in("record_id", labels)
            .select()

        if (logUpdateError) {
            console.error(`[${new Date().toISOString()}] Error updating log status:`, logUpdateError);
        } else {
            console.log(`[${new Date().toISOString()}] Log updated successfully. \ncount: ${updatedLogs.length} ${updatedLogs.length>0 ? `\ndata: \n${JSON.stringify(updatedLogs,null, 2)}` : ''}`);
        }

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
}


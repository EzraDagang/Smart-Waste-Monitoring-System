import cron from 'node-cron';
import { supabaseClient } from './databaseConnection.js';
import { LogLevels, logService } from '../utils/logger.js';

export const setupCleanupCron = () => {
    // Schedule to run every day at midnight
    cron.schedule('0 0 * * *', async () => {
    // cron.schedule('*/10 * * * * *', async () => {
        logService("cleanup-cron", "setupCleanupCron", LogLevels.INFO, "Starting daily cleanup of recovery data...");
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        await cleanupRecords(thirtyDaysAgo);
        await cleanupColumn(thirtyDaysAgo)

    });
};

const cleanupRecords = async (expiryDate: Date) =>{
    const {data: deletedRows, error: dataRecoveryError } = await supabaseClient
        .from('waste_submissions_recovery')
        .delete()
        .lt('deleted_at', expiryDate.toISOString())
        .select();

    if (dataRecoveryError) {
        logService("cleanup-cron", "cleanupRecords", LogLevels.ERROR, "Error cleaning up recovery data", dataRecoveryError);
    } else {
        logService("cleanup-cron", "cleanupRecords", LogLevels.INFO, `Cleanup of recovery data complete. count: ${deletedRows.length}`, deletedRows.length > 0 ? deletedRows : undefined);
    }
    //Update Log Status
    const ids = deletedRows ? deletedRows.map( data => data.delete_log_id) : []
    const {data: updatedLogs, error: logUpdateError} = await supabaseClient
        .from('audit_logs')
        .update({status: 'EXPIRED'})
        .in("id", ids)
        .select()

    if (logUpdateError) {
            logService("cleanup-cron", "cleanupColumn", LogLevels.ERROR, "Error updating log status", logUpdateError);
    } else {
        logService("cleanup-cron", "cleanupRecords", LogLevels.INFO, `Log updated successfully. count: ${updatedLogs.length}`, updatedLogs.length > 0 ? updatedLogs : undefined);
    }
}

const cleanupColumn = async (expiryDate: Date) => {
    const {data : deactivatedColumn, error: deactivatedColumnQueryError} = await supabaseClient
        .from("waste_columns")
        .select("column_name, label")
        .eq('is_active', false)
        .lt('deactivated_at', expiryDate.toISOString())

    if(deactivatedColumnQueryError) {
        logService("cleanup-cron", "cleanupColumn", LogLevels.ERROR, "Fail to query delete columns", deactivatedColumnQueryError);
    }
    if(deactivatedColumn) {
        const columnNames = deactivatedColumn.map(item => item.column_name)

        logService("cleanup-cron", "cleanupColumn", LogLevels.INFO, `Columns to be removed: ${columnNames}`);

        //Update Log Status
        const labels = deactivatedColumn ? deactivatedColumn.map( data => data.label) : []
        const {data: updatedLogs, error: logUpdateError} = await supabaseClient
            .from('audit_logs')
            .update({status: 'EXPIRED'})
            .in("record_id", labels)
            .select()

        if (logUpdateError) {
        logService("cleanup-cron", "cleanupRecords", LogLevels.ERROR, "Error updating log status", logUpdateError);
        } else {
            logService("cleanup-cron", "cleanupColumn", LogLevels.INFO, `Log updated successfully. count: ${updatedLogs.length}`, updatedLogs.length > 0 ? updatedLogs : undefined);
        }

        columnNames.map(async (colName) => {
            const {error: columnDeletionError} = await supabaseClient.rpc("drop_allowed_waste_data_column", {
                col_name: colName,
            })

            if (columnDeletionError) {
                logService("cleanup-cron", "cleanupColumn", LogLevels.ERROR, `Error cleaning up deactivated column: ${colName}`, columnDeletionError);
            } else {
                logService("cleanup-cron", "cleanupColumn", LogLevels.INFO, `Column deleted permanently: ${colName}`);
            }
        })
    }
}


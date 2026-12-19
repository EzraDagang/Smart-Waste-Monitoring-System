import cron from 'node-cron';
import { supabaseClient, db } from './databaseConnection.js';
import { sql, lt, inArray } from 'drizzle-orm';
import { auditLogs, wasteSubmissionsRecovery } from '../db/schema.js';
import { LogLevels, logService } from '../utils/logger.js';
import {reconcileReportArtifacts} from '../services/reportMaintenanceService.js';

export const setupCleanupCron = () => {
    // Schedule to run every day at midnight
    cron.schedule('0 0 * * *', async () => {
    // cron.schedule('*/10 * * * * *', async () => {
        logService("cleanup-cron", "setupCleanupCron", LogLevels.INFO, "Starting daily cleanup of recovery data...");
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        void reconcileReportArtifacts().catch(() =>
            logService('cleanup-cron', 'reconcileReportArtifacts', LogLevels.ERROR, 'Report cleanup failed.'));
        await cleanupRecords(thirtyDaysAgo);
        await cleanupColumn(thirtyDaysAgo)

    });
};

const cleanupRecords = async (expiryDate: Date) =>{
    // Transaction: delete recovery rows + update audit logs atomically
    const deletedRows = await db.transaction(async (tx) => {
        const rows = await tx.delete(wasteSubmissionsRecovery)
            .where(lt(wasteSubmissionsRecovery.deletedAt, expiryDate))
            .returning();

        const ids = rows.map(row => row.deleteLogId).filter((id): id is string => !!id);

        if (ids.length > 0) {
            await tx.update(auditLogs)
                .set({ status: 'EXPIRED' })
                .where(inArray(auditLogs.id, ids));
        }

        return rows;
    });

    logService("cleanup-cron", "cleanupRecords", LogLevels.INFO, `Cleanup of recovery data complete. count: ${deletedRows.length}`, deletedRows.length > 0 ? JSON.stringify(deletedRows, null, 2) : undefined);
}

const cleanupColumn = async (expiryDate: Date) => {
    // 1. Fetch deactivated columns (outside transaction)
    const {data : deactivatedColumn, error: deactivatedColumnQueryError} = await supabaseClient
        .from("waste_columns")
        .select("column_name, label")
        .eq('is_active', false)
        .lt('deactivated_at', expiryDate.toISOString())

    if(deactivatedColumnQueryError) {
        logService("cleanup-cron", "cleanupColumn", LogLevels.ERROR, "Fail to query delete columns", JSON.stringify(deactivatedColumnQueryError, null, 2));
        return;
    }

    if(!deactivatedColumn || deactivatedColumn.length === 0) return;

    const columnNames = deactivatedColumn.map(item => item.column_name)
    const labels = deactivatedColumn.map(item => item.label)

    logService("cleanup-cron", "cleanupColumn", LogLevels.INFO, `Columns to be removed: ${columnNames}`);

    // 2. Update logs + drop columns atomically
    await db.transaction(async (tx) => {
        await tx.update(auditLogs)
            .set({status: 'EXPIRED'})
            .where(inArray(auditLogs.recordId, labels));

        for (const colName of columnNames) {
            await tx.execute(sql`SELECT drop_allowed_waste_data_column(${colName}::text)`);
        }
    });

    logService("cleanup-cron", "cleanupColumn", LogLevels.INFO, `Columns deleted permanently: ${columnNames}`);
}


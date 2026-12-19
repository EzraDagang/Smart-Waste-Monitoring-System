import cron from 'node-cron';
import { supabaseClient, db } from './databaseConnection.js';
import { sql, lt, inArray } from 'drizzle-orm';
import { auditLogs, wasteSubmissionsRecovery } from '../db/schema.js';
import { LogLevels, logService } from '../utils/logger.js';
import { ApplicationError } from '../utils/applicationError.js';
import { reconcileReportArtifacts } from '../services/reportMaintenanceService.js';

const logCleanupError = (method: string, error: unknown, message: string) => {
    const appError = ApplicationError.fromCaughtError(error, message);
    logService("cleanup-cron", method, LogLevels.ERROR, message, {
        errorType: appError.errorType,
        statusCode: appError.statusCode,
        message: appError.message,
        cause: error instanceof Error ? error.message : error,
    });
};

export const setupCleanupCron = () => {
    // Schedule daily at midnight.
    cron.schedule('0 0 * * *', async () => {
        logService("cleanup-cron", "setupCleanupCron", LogLevels.INFO, "Starting cleanup of expired recovery data and columns...");
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        try {
            await cleanupRecords(thirtyDaysAgo);
        } catch (error) {
            logCleanupError("cleanupRecords", error, "Failed to clean up recovery records");
        }
        try {
            await cleanupColumn(thirtyDaysAgo);
        } catch (error) {
            logCleanupError("cleanupColumn", error, "Failed to clean up deactivated columns");
        }
        try {
            await reconcileReportArtifacts();
        } catch {
            logService("cleanup-cron", "reconcileReportArtifacts", LogLevels.ERROR, "Failed to reconcile report artifacts");
        }
    });
};

const cleanupRecords = async (expiryDate: Date) =>{
    // Transaction: delete recovery rows + update audit logs atomically
    const deletedRows = await db.transaction(async (tx) => {
        const rows = await tx.delete(wasteSubmissionsRecovery)
            .where(lt(wasteSubmissionsRecovery.deletedAt, expiryDate))
            .returning({ deleteLogId: wasteSubmissionsRecovery.deleteLogId });

        const ids = rows.map(row => row.deleteLogId).filter((id): id is string => !!id);

        if (ids.length > 0) {
            await tx.update(auditLogs)
                .set({ status: 'EXPIRED' })
                .where(inArray(auditLogs.id, ids));
        }

        return rows;
    });

    logService("cleanup-cron", "cleanupRecords", LogLevels.INFO, `Recovery data cleanup complete. Deleted ${deletedRows.length} records.`);
}

const cleanupColumn = async (expiryDate: Date) => {
    // 1. Fetch deactivated columns (outside transaction)
    const {data : deactivatedColumn, error: deactivatedColumnQueryError} = await supabaseClient
        .from("waste_columns")
        .select("column_name, label")
        .eq('is_active', false)
        .lt('deactivated_at', expiryDate.toISOString())

    if(deactivatedColumnQueryError) {
        throw deactivatedColumnQueryError;
    }

    if(!deactivatedColumn || deactivatedColumn.length === 0) {
        logService("cleanup-cron", "cleanupColumn", LogLevels.INFO, "No deactivated columns to remove.");
        return;
    }

    const columnNames = deactivatedColumn.map(item => item.column_name)
    const labels = deactivatedColumn.map(item => item.label)

    logService("cleanup-cron", "cleanupColumn", LogLevels.INFO, `Removing ${columnNames.length} deactivated columns.`, { columnNames });

    // 2. Update logs + drop columns atomically
    await db.transaction(async (tx) => {
        await tx.update(auditLogs)
            .set({status: 'EXPIRED'})
            .where(inArray(auditLogs.recordId, labels));

        for (const colName of columnNames) {
            await tx.execute(sql`SELECT drop_allowed_waste_data_column(${colName}::text)`);
        }
    });

    logService("cleanup-cron", "cleanupColumn", LogLevels.INFO, `Permanently removed ${columnNames.length} columns.`, { columnNames });
}


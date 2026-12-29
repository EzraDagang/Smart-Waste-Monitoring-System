import cron from 'node-cron';
import { db } from './databaseConnection.js';
import { expireByIds, expireByRecordIds } from '../repositories/auditLogsRepository.js';
import { dropColumn } from '../db/operations/wasteColumnOperations.js';
import { listExpired } from '../repositories/wasteColumnsRepository.js';
import { removeExpired } from '../repositories/wasteSubmissionsRecoveryRepository.js';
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
        const rows = await removeExpired(tx, expiryDate);

        const ids = rows.map(row => row.deleteLogId).filter((id): id is string => !!id);

        if (ids.length > 0) {
            await expireByIds(tx, ids);
        }

        return rows;
    });

    logService("cleanup-cron", "cleanupRecords", LogLevels.INFO, `Recovery data cleanup complete. Deleted ${deletedRows.length} records.`);
}

const cleanupColumn = async (expiryDate: Date) => {
    // 1. Fetch deactivated columns (outside transaction)
    const { data: deactivatedColumn, error: deactivatedColumnQueryError } = await listExpired(expiryDate);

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
        await expireByRecordIds(tx, labels);

        for (const colName of columnNames) {
            await dropColumn(tx, colName);
        }
    });

    logService("cleanup-cron", "cleanupColumn", LogLevels.INFO, `Permanently removed ${columnNames.length} columns.`, { columnNames });
}


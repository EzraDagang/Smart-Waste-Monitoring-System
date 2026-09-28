import type { Request, Response } from "express";
import auditServices from "../services/auditService.js";
import { logController, LogLevels } from "../utils/logger.js";
import getFriendlyErrorMessage from "../utils/apiError.js";

export const getLogs = async (req: Request, res: Response) => {
    const startTime = performance.now();

    logController(req, res, LogLevels.INFO, "Fetching audit logs");

    try {
        const page = req.query.page ? parseInt(req.query.page as string) : undefined;
        const pageSize = req.query.pageSize ? parseInt(req.query.pageSize as string) : undefined;

        let filters;
        if (req.query.filters) {
            try {
                filters = JSON.parse(req.query.filters as string);
            } catch {
                const durationMs = Math.round(performance.now() - startTime);
                logController(req, res, LogLevels.WARN, "Query param 'filters' is not valid JSON", durationMs);
                return res.status(400).json({ message: "Invalid filters format." });
            }
        }

        const logs = await auditServices.getLogs(page, pageSize, filters);
        const durationMs = Math.round(performance.now() - startTime);

        if (!logs?.data) {
            logController(req, res, LogLevels.WARN, "Audit log query returned no data", durationMs);
            return res.status(500).json({ message: "Failed to fetch audit logs." });
        }

        res.status(200).json(logs);
        logController(
            req,
            res,
            LogLevels.INFO,
            `Successfully retrieved ${logs.data.length} audit log(s) out of ${logs.total}`,
            durationMs,
            { page, pageSize, filters }
        );
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);

        res.status(500).json({
            message: getFriendlyErrorMessage(error, "Failed to fetch audit logs.")
        });
        logController(req, res, LogLevels.ERROR, `Error fetching audit logs: ${error.message || error}`, durationMs);
    }
};

export const restoreRecords = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const performedBy = req.user?.email || 'System';
    const { ids, logId } = req.body;

    logController(req, res, LogLevels.INFO, `Restoring ${Array.isArray(ids) ? ids.length : 0} record(s) from audit log ${logId || 'missing'} by ${performedBy}`);

    try {
        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, "Invalid or empty record IDs provided for restoration", durationMs);
            return res.status(400).json({ message: "Invalid or empty record IDs provided for restoration." });
        }

        if (!logId) {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, "Audit Log ID is missing for restoration", durationMs);
            return res.status(400).json({ message: "Audit Log ID is required for restoration." });
        }

        const restoredData = await auditServices.restoreRecords(ids, logId, performedBy);
        const durationMs = Math.round(performance.now() - startTime);

        res.status(200).json({ message: 'Records restored successfully', data: restoredData });
        logController(req, res, LogLevels.INFO, `Successfully restored ${ids.length} record(s)`, durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);

        res.status(500).json({
            message: getFriendlyErrorMessage(error, "Failed to restore records.")
        });
        logController(req, res, LogLevels.ERROR, `Error restoring records: ${error.message || error}`, durationMs);
    }
};

export const restoreColumn = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const performedBy = req.user?.email || 'System';
    const { columnName: columnLabel, logId } = req.body;

    logController(req, res, LogLevels.INFO, `Restoring column '${columnLabel || 'missing'}' from audit log ${logId || 'missing'} by ${performedBy}`);

    try {
        if (!columnLabel || typeof columnLabel !== 'string') {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, "Column name is missing or invalid in request", durationMs);
            return res.status(400).json({ message: "Column name is required." });
        }

        if (!logId) {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, "Audit Log ID is missing for column restoration", durationMs);
            return res.status(400).json({ message: "Audit Log ID is required for column restoration." });
        }

        await auditServices.restoreColumn(columnLabel, logId, performedBy);
        const durationMs = Math.round(performance.now() - startTime);

        res.status(200).json({ message: `Column "${columnLabel}" has been successfully restored.` });
        logController(req, res, LogLevels.INFO, `Successfully restored column '${columnLabel}'`, durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);

        res.status(500).json({
            message: getFriendlyErrorMessage(error, "Failed to restore column.")
        });
        logController(req, res, LogLevels.ERROR, `Error restoring column '${columnLabel}': ${error.message || error}`, durationMs);
    }
};

import type { Request, Response } from "express";
import auditServices from "../services/auditService.js";

// Normalize DB codes & exceptions into clean client message objects
const getFriendlyErrorMessage = (error: any, defaultMsg: string): string => {
    if (!error) return defaultMsg;
    if (typeof error === 'string') return error;

    switch (error.code) {
        case '23503': // Foreign Key Violation
            return "Referenced record for audit action does not exist.";
        case '23505': // Unique Violation
            return "Audit log or restored record already exists.";
        case 'PGRST116': // Single row result fail
            return "Requested audit log record was not found.";
        default:
            return error.details || error.message || defaultMsg;
    }
};

export const getLogs = async (req: Request, res: Response) => {
    console.log("GET /audit/ - Fetching audit logs");

    try {
        const page = req.query.page ? parseInt(req.query.page as string) : undefined;
        const pageSize = req.query.pageSize ? parseInt(req.query.pageSize as string) : undefined;
        const filters = req.query.filters ? JSON.parse(req.query.filters as string) : undefined;

        const logs = await auditServices.getLogs(page, pageSize, filters);
        res.status(200).json(logs);
    } catch (error) {
        console.error("Error in GET /audit/:", error);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to fetch audit logs.") });
    }
};

export const restoreRecords = async (req: Request, res: Response) => {
    const performedBy = req.user?.email || req.body.performedBy || 'System';
    console.log("POST /audit/restore - Restoring records by:", performedBy);

    try {
        const { ids, logId } = req.body;

        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ message: "Invalid or empty record IDs provided for restoration." });
        }

        if (!logId) {
            return res.status(400).json({ message: "Audit Log ID is required for restoration." });
        }

        const restoredData = await auditServices.restoreRecords(ids, logId, performedBy);
        res.status(200).json({ message: 'Records restored successfully', data: restoredData });
    } catch (error) {
        console.error("Error in POST /audit/restore:", error);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to restore records.") });
    }
};

export const restoreColumn = async (req: Request, res: Response) => {
    const performedBy = req.user?.email || req.body.performedBy || 'System';
    const { columnName, logId } = req.body;

    console.log(`POST /audit/restore-column - Restoring column "${columnName}" by: ${performedBy}`);

    try {
        // 1. Input Validation
        if (!columnName || typeof columnName !== 'string') {
            return res.status(400).json({ message: "Column name is required." });
        }

        if (!logId) {
            return res.status(400).json({ message: "Audit Log ID is required for column restoration." });
        }

        // 2. Execute Service Call
        await auditServices.restoreColumn(columnName, logId, performedBy);

        // 3. Return Success Response
        return res.status(200).json({
            message: `Column "${columnName}" has been successfully restored.`
        });

    } catch (error: any) {
        console.error(`Error in POST /audit/restore-column for column "${columnName}":`, error);

        // Pass to helper for a clean, user-friendly error response
        return res.status(500).json({
            message: getFriendlyErrorMessage(error, "Failed to restore column.")
        });
    }
};

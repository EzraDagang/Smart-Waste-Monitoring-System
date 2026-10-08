import type { Request, Response, NextFunction } from "express";
import auditServices from "../services/auditService.js";
import type { AuditLogFilter } from "../types/auditLog.js";

interface RestoreRecordsRequestBody {
    ids: string[];
    logId: string;
}

interface RestoreColumnRequestBody {
    columnName: string;
    logId: string;
}

export const getLogs = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const page = req.query.page ? parseInt(req.query.page as string) : undefined;
        const pageSize = req.query.pageSize ? parseInt(req.query.pageSize as string) : undefined;

        let filters: AuditLogFilter[] | undefined;
        if (req.query.filters) {
            try {
                filters = JSON.parse(req.query.filters as string);
            } catch {
                return res.status(400).json({ message: "Invalid filters format." });
            }
        }

        const logs = await auditServices.getLogs(page, pageSize, filters);

        if (!logs?.data) {
            return res.status(500).json({ message: "Failed to fetch audit logs." });
        }

        res.status(200).json(logs);
    } catch (error: any) {
        next(error);
    }
};

export const restoreRecords = async (req: Request<{}, {}, RestoreRecordsRequestBody>, res: Response, next: NextFunction) => {
    const performedBy = req.user?.email || 'System';
    const { ids, logId } = req.body;

    try {
        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ message: "Invalid or empty record IDs provided for restoration." });
        }

        if (!logId) {
            return res.status(400).json({ message: "Audit Log ID is required for restoration." });
        }

        const restoredData = await auditServices.restoreRecords(ids, logId, performedBy);

        res.status(200).json({ message: 'Records restored successfully', data: restoredData });
    } catch (error: any) {
        next(error);
    }
};

export const restoreColumn = async (req: Request<{}, {}, RestoreColumnRequestBody>, res: Response, next: NextFunction) => {
    const performedBy = req.user?.email || 'System';
    const { columnName: columnLabel, logId } = req.body;

    try {
        if (!columnLabel || typeof columnLabel !== 'string') {
            return res.status(400).json({ message: "Column name is required." });
        }

        if (!logId) {
            return res.status(400).json({ message: "Audit Log ID is required for column restoration." });
        }

        await auditServices.restoreColumn(columnLabel, logId, performedBy);

        res.status(200).json({ message: `Column "${columnLabel}" has been successfully restored.` });
    } catch (error: any) {
        next(error);
    }
};

interface DeleteColumnPermanentlyRequestBody {
    logId: string;
}

export const deleteColumnPermanently = async (req: Request<{}, {}, DeleteColumnPermanentlyRequestBody>, res: Response, next: NextFunction) => {
    const { logId } = req.body;

    try {
        if (!logId) {
            return res.status(400).json({ message: "Audit Log ID is required for permanent column deletion." });
        }

        await auditServices.deleteColumnPermanently(logId);

        res.status(200).json({ message: "Column has been permanently deleted." });
    } catch (error: any) {
        next(error);
    }
};

interface DeleteRecordsPermanentlyRequestBody {
    logId: string;
}

export const deleteRecordsPermanently = async (req: Request<{}, {}, DeleteRecordsPermanentlyRequestBody>, res: Response, next: NextFunction) => {
    const { logId } = req.body;

    try {
        if (!logId) {
            return res.status(400).json({ message: "Audit Log ID is required for permanent record deletion." });
        }

        await auditServices.deleteRecordsPermanently(logId);

        res.status(200).json({ message: "Records have been permanently deleted." });
    } catch (error: any) {
        next(error);
    }
};

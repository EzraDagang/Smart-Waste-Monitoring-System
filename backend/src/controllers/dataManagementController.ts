import type { Request, Response } from "express";
import dataManagementServices from "../services/dataManagementService.js";
import { logController, LogLevels } from "../utils/logger.js";
import getFriendlyErrorMessage from "../utils/apiError.js";

export const getSummary = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const { year } = req.query;

    logController(req, res, LogLevels.INFO, `Fetching summary for year: ${year || 'current'}`);

    try {
        const summary = await dataManagementServices.getSummaryByYear(
            (year as string) || new Date().getFullYear().toString()
        );
        const durationMs = Math.round(performance.now() - startTime);

        res.json(summary);
        logController(req, res, LogLevels.INFO, "Successfully fetched summary data", durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to fetch summary data.") });
        logController(req, res, LogLevels.ERROR, `Error fetching summary data: ${error.message || error}`, durationMs);
    }
};

export const getAllData = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const page = parseInt(req.query.page as string);
    const pageSize = parseInt(req.query.pageSize as string);
    const filters = req.query.filters ? JSON.parse(req.query.filters as string) : undefined;

    logController(
        req,
        res,
        LogLevels.INFO,
        `Fetching approved data ${!isNaN(page) ? '(Page: ' + page + ')' : 'all'} with filters: ${JSON.stringify(filters)}`
    );

    try {
        const result = await dataManagementServices.getAllData(
            !isNaN(page) ? page : undefined,
            !isNaN(pageSize) ? pageSize : undefined,
            filters
        );
        const durationMs = Math.round(performance.now() - startTime);

        res.json(result);
        logController(req, res, LogLevels.INFO, "Successfully retrieved data list", durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to retrieve data list.") });
        logController(req, res, LogLevels.ERROR, `Error retrieving data list: ${error.message || error}`, durationMs);
    }
};

export const addData = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const performedBy = (req.user?.email) || 'System';

    logController(req, res, LogLevels.INFO, `Adding new data submitted by ${performedBy}`);

    try {
        const newData = await dataManagementServices.addData(req.body, performedBy);

        // Handle service soft failures (if service returns error object instead of throwing)
        if (newData && (newData as any).code) {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, "Failed to add data (soft error)", durationMs);
            return res.status(400).json({ message: getFriendlyErrorMessage(newData, "Failed to add data.") });
        }

        const durationMs = Math.round(performance.now() - startTime);
        res.status(201).json(newData);
        logController(req, res, LogLevels.INFO, "Successfully added new data record", durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to add new data record.") });
        logController(req, res, LogLevels.ERROR, `Error adding new data record: ${error.message || error}`, durationMs);
    }
};

export const addColumn = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const performedBy = (req.user?.email) || 'System';

    logController(req, res, LogLevels.INFO, `Adding new column '${req.body.colLabel}' submitted by ${performedBy}`);

    try {
        const error = await dataManagementServices.addColumn(req.body.colLabel, req.body.colType, req.body.defaultVal, performedBy);
        const durationMs = Math.round(performance.now() - startTime);

        if (error) {
            const userMessage = error.code === '23505'
                ? `A column named "${req.body.colLabel}" already exists.`
                : getFriendlyErrorMessage(error, "Failed to add column.");

            logController(req, res, LogLevels.WARN, `Failed to add column: ${userMessage}`, durationMs);
            return res.status(400).json({ message: userMessage });
        }

        res.json(true);
        logController(req, res, LogLevels.INFO, `Successfully added column '${req.body.colLabel}'`, durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Error adding column.") });
        logController(req, res, LogLevels.ERROR, `Error adding column: ${error.message || error}`, durationMs);
    }
};

export const dropColumn = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const performedBy = (req.user?.email) || 'System';

    logController(req, res, LogLevels.INFO, `Dropping column '${req.body.colName}' submitted by ${performedBy}`);

    try {
        const error = await dataManagementServices.dropAllowedColumn(req.body.colName, performedBy);
        const durationMs = Math.round(performance.now() - startTime);

        if (error) {
            logController(req, res, LogLevels.WARN, `Dropping column failed: ${error.message || error}`, durationMs);
            return res.status(400).json({ message: getFriendlyErrorMessage(error, "Failed to drop column.") });
        }

        res.json(true);
        logController(req, res, LogLevels.INFO, `Successfully dropped column '${req.body.colName}'`, durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Error removing column.") });
        logController(req, res, LogLevels.ERROR, `Error removing column: ${error.message || error}`, durationMs);
    }
};

export const updateData = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const performedBy = (req.user?.email) || 'System';

    logController(req, res, LogLevels.INFO, `Updating data for ID: ${req.params.id}`);

    try {
        const updated = await dataManagementServices.updateData(<string>req.params.id, req.body, performedBy);
        const durationMs = Math.round(performance.now() - startTime);

        if (updated) {
            res.json(updated);
            logController(req, res, LogLevels.INFO, `Successfully updated record ${req.params.id}`, durationMs);
        } else {
            logController(req, res, LogLevels.WARN, `Record ${req.params.id} not found`, durationMs);
            res.status(404).json({ message: "Requested record not found." });
        }
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to update record.") });
        logController(req, res, LogLevels.ERROR, `Error updating record ${req.params.id}: ${error.message || error}`, durationMs);
    }
};

export const deleteMultipleData = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const performedBy = (req.user?.email) || 'System';

    logController(req, res, LogLevels.INFO, "Deleting multiple data records");

    try {
        const { ids } = req.body;
        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, "Invalid or empty IDs array provided", durationMs);
            return res.status(400).json({ message: "Invalid or empty IDs array provided." });
        }

        await dataManagementServices.deleteMultipleData(ids, performedBy);
        const durationMs = Math.round(performance.now() - startTime);

        res.status(204).send();
        logController(req, res, LogLevels.INFO, `Successfully deleted ${ids.length} records`, durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to delete selected items.") });
        logController(req, res, LogLevels.ERROR, `Error deleting multiple records: ${error.message || error}`, durationMs);
    }
};

export const deleteData = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const performedBy = (req.user?.email) || 'System';

    logController(req, res, LogLevels.INFO, `Deleting data record ID: ${req.params.id}`);

    try {
        if (!req.params.id) {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, "Record ID is missing in request", durationMs);
            return res.status(400).json({ message: "Record ID is required." });
        }

        await dataManagementServices.deleteData(<string>req.params.id, performedBy);
        const durationMs = Math.round(performance.now() - startTime);

        res.status(204).send();
        logController(req, res, LogLevels.INFO, `Successfully deleted record ${req.params.id}`, durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to delete record.") });
        logController(req, res, LogLevels.ERROR, `Error deleting record ${req.params.id}: ${error.message || error}`, durationMs);
    }
};
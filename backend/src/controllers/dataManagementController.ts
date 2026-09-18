import type { Request, Response } from "express";
import dataManagementServices from "../services/dataManagementService.js";

// Centralized helper to format DB codes and unexpected exceptions into safe, friendly messages
const getFriendlyErrorMessage = (error: any, defaultMsg: string): string => {
    if (!error) return defaultMsg;

    // Direct string passed from service or custom throw
    if (typeof error === 'string') return error;

    // Postgres / Database Driver Error Codes
    switch (error.code) {
        case '23505': // Unique Violation
            return "A record or column with this name already exists.";
        case '23502': // Not Null Violation
            return "Required fields cannot be empty.";
        case '23503': // Foreign Key Violation
            return "Referenced record or relationship does not exist.";
        case '22001': // String Data Right Truncation
            return "Input value is too long.";
        case '42703': // Undefined Column / Invalid Identifier
            return "Invalid column selection or parameter format.";
        default:
            return error.details || error.message || defaultMsg;
    }
};

export const getSummary = async (req: Request, res: Response) => {
    const { year } = req.query;
    console.log(`GET /data-management/summary - Fetching summary for year: ${year}`);
    try {
        const summary = await dataManagementServices.getSummaryByYear(
            (year as string) || new Date().getFullYear().toString()
        );
        res.json(summary);
    } catch (error) {
        console.error("Error in GET /data-management/summary:", error);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to fetch summary data.") });
    }
};

export const getAllData = async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string);
        const pageSize = parseInt(req.query.pageSize as string);
        const filters = req.query.filters ? JSON.parse(req.query.filters as string) : undefined;

        console.log(`GET /data-management/ - Fetching approved data ${!isNaN(page) ? '(Page: ' + page + ')' : 'all'} with filters: ${JSON.stringify(filters)}`);

        const result = await dataManagementServices.getAllData(
            !isNaN(page) ? page : undefined,
            !isNaN(pageSize) ? pageSize : undefined,
            filters
        );
        res.json(result);
    } catch (error) {
        console.error("Error in GET /data-management/:", error);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to retrieve data list.") });
    }
};

export const addData = async (req: Request, res: Response) => {
    const performedBy = (req.user?.email) || 'System';
    console.log("POST /data-management/ - Adding new data", req.body);
    console.log("POST /data-management/ - Submitted By", performedBy);

    try {
        const newData = await dataManagementServices.addData(req.body, performedBy);

        // Handle service soft failures (if service returns error object instead of throwing)
        if (newData && (newData as any).code) {
            return res.status(400).json({ message: getFriendlyErrorMessage(newData, "Failed to add data.") });
        }

        res.status(201).json(newData);
    } catch (error) {
        console.error("Error in POST /data-management/:", error);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to add new data record.") });
    }
};

export const addColumn = async (req: Request, res: Response) => {
    const performedBy = (req.user?.email) || 'System';
    try {
        console.log("POST /data-management/ - Adding new column", req.body);
        console.log("POST /data-management/ - Submitted By", performedBy);

        const error = await dataManagementServices.addColumn(req.body.colLabel, req.body.colType, req.body.defaultVal, performedBy);

        if (error) {
            console.warn(`POST /data-management/ - Failed to add column:`, error);

            const userMessage = error.code === '23505'
                ? `A column named "${req.body.colLabel}" already exists.`
                : getFriendlyErrorMessage(error, "Failed to add column.");

            return res.status(400).json({ message: userMessage });
        }

        res.json(true);
    } catch (error) {
        console.error("Error in POST /data-management/:", error);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Error adding column.") });
    }
};

export const dropColumn = async (req: Request, res: Response) => {
    const performedBy = (req.user?.email) || 'System';
    try {
        console.log("DELETE /data-management/ - Dropping a column", req.body);
        console.log("DELETE /data-management/ - Submitted By", performedBy);

        const error = await dataManagementServices.dropAllowedColumn(req.body.colName, performedBy);

        if (error) {
            console.warn(`DELETE /data-management/column - Dropping column failed:`, error);
            return res.status(400).json({ message: getFriendlyErrorMessage(error, "Failed to drop column.") });
        }

        res.json(true);
    } catch (error) {
        console.error("Error in DELETE /data-management/column:", error);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Error removing column.") });
    }
};

export const updateData = async (req: Request, res: Response) => {
    const performedBy = (req.user?.email) || 'System';
    console.log(`PUT /data-management/${req.params.id} - Updating data`, req.body);

    try {
        const updated = await dataManagementServices.updateData(<string>req.params.id, req.body, performedBy);

        if (updated) {
            res.json(updated);
        } else {
            console.warn(`PUT /data-management/${req.params.id} - Data not found`);
            res.status(404).json({ message: "Requested record not found." });
        }
    } catch (error) {
        console.error(`Error in PUT /data-management/${req.params.id}:`, error);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to update record.") });
    }
};

export const deleteMultipleData = async (req: Request, res: Response) => {
    const performedBy = (req.user?.email) || 'System';
    console.log(`DELETE /data-management/ - Deleting multiple data`, req.body.ids);

    try {
        const { ids } = req.body;
        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ message: "Invalid or empty IDs array provided." });
        }

        await dataManagementServices.deleteMultipleData(ids, performedBy);
        res.status(204).send();
    } catch (error) {
        console.error(`Error in DELETE /data-management/:`, error);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to delete selected items.") });
    }
};

export const deleteData = async (req: Request, res: Response) => {
    const performedBy = (req.user?.email) || 'System';
    console.log(`DELETE /data-management/${req.params.id} - Deleting data`);

    try {
        if (!req.params.id) {
            return res.status(400).json({ message: "Record ID is required." });
        }

        await dataManagementServices.deleteData(<string>req.params.id, performedBy);
        res.status(204).send();
    } catch (error) {
        console.error(`Error in DELETE /data-management/${req.params.id}:`, error);
        res.status(500).json({ message: getFriendlyErrorMessage(error, "Failed to delete record.") });
    }
};
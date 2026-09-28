import type { Request, Response } from 'express';
import configServices from '../services/config-services.js';
import { logController, LogLevels } from '../utils/logger.js';
import getFriendlyErrorMessage from '../utils/apiError.js';

export const getConfigByKey = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const { key } = req.params;

    logController(req, res, LogLevels.INFO, `Fetching config for key: ${key || 'missing'}`);

    try {
        if (!key) {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, "Config key is missing in request", durationMs);
            return res.status(400).json({ message: "Config key is required." });
        }

        const config = await configServices.getConfig(<string>key);
        const durationMs = Math.round(performance.now() - startTime);

        if (config === null || config === undefined) {
            logController(req, res, LogLevels.WARN, `Config '${key}' resolved to a null value`, durationMs);
            return res.status(404).json({ message: "Requested config not found." });
        }

        res.status(200).json(config);
        logController(req, res, LogLevels.INFO, `Successfully fetched config for key '${key}'`, durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);
        const isNotFound = error?.code === 'PGRST116';
        const status = isNotFound ? 404 : 500;

        res.status(status).json({
            message: getFriendlyErrorMessage(error, "Failed to fetch config.")
        });
        logController(req, res, LogLevels.ERROR, `Error fetching config '${key}': ${error.message || error}`, durationMs);
    }
};

export const updateConfigByKey = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const { key } = req.params;
    const { value } = req.body;
    const performedBy = (req.user?.email) || 'System';

    logController(req, res, LogLevels.INFO, `Updating config '${key || 'missing'}' submitted by ${performedBy}`);

    try {
        if (!key) {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, "Config key is missing in request", durationMs);
            return res.status(400).json({ message: "Config key is required." });
        }

        if (value === undefined) {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, `Config value is missing for key '${key}'`, durationMs);
            return res.status(400).json({ message: "Config value is required." });
        }

        await configServices.updateConfig(key as string, value);
        const durationMs = Math.round(performance.now() - startTime);

        res.status(200).json({ success: true, message: 'Config updated successfully' });
        logController(req, res, LogLevels.INFO, `Successfully updated config for key '${key}'`, durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);

        res.status(500).json({
            message: getFriendlyErrorMessage(error, "Failed to update config.")
        });
        logController(req, res, LogLevels.ERROR, `Error updating config '${key}': ${error.message || error}`, durationMs);
    }
};

export const fetchColumnConfig = async (req: Request, res: Response) => {
    const startTime = performance.now();

    logController(req, res, LogLevels.INFO, "Fetching column config");

    try {
        const columns = await configServices.getColumnConfig();
        const durationMs = Math.round(performance.now() - startTime);

        if (columns === null || columns === undefined) {
            logController(req, res, LogLevels.WARN, "Column config query returned no data", durationMs);
            return res.status(500).json({ message: "Failed to fetch waste columns." });
        }

        res.status(200).json(columns);
        logController(req, res, LogLevels.INFO, `Successfully retrieved ${Array.isArray(columns) ? columns.length : 0} column config(s)`, durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);

        res.status(500).json({
            message: getFriendlyErrorMessage(error, "Failed to fetch waste columns.")
        });
        logController(req, res, LogLevels.ERROR, `Error fetching column config: ${error.message || error}`, durationMs);
    }
};

export const toggleFormConfig = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const { colName } = req.body;
    const performedBy = (req.user?.email) || 'System';

    logController(req, res, LogLevels.INFO, `Toggling form config for column '${colName || 'missing'}' by ${performedBy}`);

    try {
        if (!colName || typeof colName !== 'string') {
            const durationMs = Math.round(performance.now() - startTime);
            logController(req, res, LogLevels.WARN, "Column name is missing or invalid in request", durationMs);
            return res.status(400).json({ message: "Column name is required." });
        }

        const columns = await configServices.toggleFormConfig(colName);
        const durationMs = Math.round(performance.now() - startTime);

        if (columns === null || columns === undefined) {
            logController(req, res, LogLevels.WARN, `Toggle returned no data for column '${colName}'`, durationMs);
            return res.status(500).json({
                message: `Failed to toggle form config for column ${colName}.`
            });
        }

        res.status(200).json(columns);
        logController(req, res, LogLevels.INFO, `Successfully toggled form config for column '${colName}'`, durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);

        res.status(500).json({
            message: getFriendlyErrorMessage(error, `Failed to toggle form config for column ${colName}.`)
        });
        logController(req, res, LogLevels.ERROR, `Error toggling form config for column '${colName}': ${error.message || error}`, durationMs);
    }
};

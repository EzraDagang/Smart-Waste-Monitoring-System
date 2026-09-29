import type { Request, Response, NextFunction } from 'express';
import configServices from '../services/configService.js';

export const getConfigByKey = async (req: Request, res: Response, next: NextFunction) => {
    const { key } = req.params;

    try {
        if (!key) {
            return res.status(400).json({ message: "Config key is required." });
        }

        const config = await configServices.getConfig(<string>key);

        if (config === null || config === undefined) {
            return res.status(404).json({ message: "Requested config not found." });
        }

        res.status(200).json(config);
    } catch (error: any) {
        next(error);
    }
};

export const updateConfigByKey = async (req: Request, res: Response, next: NextFunction) => {
    const { key } = req.params;
    const { value } = req.body;
    const performedBy = (req.user?.email) || 'System';

    try {
        if (!key) {
            return res.status(400).json({ message: "Config key is required." });
        }

        if (value === undefined) {
            return res.status(400).json({ message: "Config value is required." });
        }

        await configServices.updateConfig(key as string, value);

        res.status(200).json({ success: true, message: 'Config updated successfully' });
    } catch (error: any) {
        next(error);
    }
};

export const fetchColumnConfig = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const columns = await configServices.getColumnConfig();

        if (columns === null || columns === undefined) {
            return res.status(500).json({ message: "Failed to fetch waste columns." });
        }

        res.status(200).json(columns);
    } catch (error: any) {
        next(error);
    }
};

export const toggleFormConfig = async (req: Request, res: Response, next: NextFunction) => {
    const { colName } = req.body;
    const performedBy = (req.user?.email) || 'System';

    try {
        if (!colName || typeof colName !== 'string') {
            return res.status(400).json({ message: "Column name is required." });
        }

        const columns = await configServices.toggleFormConfig(colName);

        if (columns === null || columns === undefined) {
            return res.status(500).json({
                message: `Failed to toggle form config for column ${colName}.`
            });
        }

        res.status(200).json(columns);
    } catch (error: any) {
        next(error);
    }
};

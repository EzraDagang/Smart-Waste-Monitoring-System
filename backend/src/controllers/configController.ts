import type { Request, Response } from 'express';
import configServices from '../services/config-services.js';

export const getConfigByKey = async (req: Request, res: Response): Promise<void> => {
    try {
        const { key } = req.params;

        if (!key) {
            res.status(400).json({ error: 'Config key is required' });
            return;
        }

        const config = await configServices.getConfig(<string>key);
        res.status(200).json(config);
    } catch (error: any) {
        console.error('Fetch config error:', error.message);
        res.status(500).json({ error: 'Failed to fetch config' });
    }
};

export const updateConfigByKey = async (req: Request, res: Response): Promise<void> => {
    try {
        const { key } = req.params;
        const { value } = req.body;

        if (!key) {
            res.status(400).json({ error: 'Config key is required' });
            return;
        }

        await configServices.updateConfig(key as string, value);
        res.status(200).json({ success: true, message: 'Config updated successfully' });
    } catch (error: any) {
        console.error('Update config error:', error.message);
        res.status(500).json({ error: error.message || 'Failed to update config' });
    }
};

export const fetchColumnConfig = async (req: Request, res: Response): Promise<void> => {
    console.log("GET /config/column - fetching column config");
    try {
        // Calling your service layer for waste columns
        const columns = await configServices.getColumnConfig();
        res.status(200).json(columns);
    } catch (error: any) {
        console.error('Fetch columns error:', error.message);
        res.status(500).json({ error: 'Failed to fetch waste columns' });
    }
};

export const toggleFormConfig = async (req: Request, res: Response): Promise<void> => {
    console.log("PUT /config/form - toggle form config");
    try {
        // Calling your service layer for waste columns
        const columns = await configServices.toggleFormConfig(req.body.colName)
        res.status(200).json(columns);
    } catch (error: any) {
        console.error('toggle form config error:', error.message);
        res.status(500).json({ error: 'fail to toggle form config for column ' + req.body.colName });
    }
};
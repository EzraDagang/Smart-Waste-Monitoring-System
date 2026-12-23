import type { NextFunction, Request, Response } from 'express';
import kpiService from '../services/kpiService.js';
import { ApplicationError } from '../utils/applicationError.js';

const parseId = (value: string | string[] | undefined) => {
    const id = Number(value);
    if (!value || !/^\d+$/.test(String(value)) || !Number.isSafeInteger(id) || id <= 0) {
        throw new ApplicationError('VALIDATION_ERROR', 'Invalid KPI target ID.', 400);
    }
    return id;
};

export const getKpiTargets = async (_req: Request, res: Response, next: NextFunction) => {
    try { res.status(200).json(await kpiService.getKpiTargets()); } catch (error) { next(error); }
};

export const createKpiTarget = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(await kpiService.createKpiTarget(req.body)); } catch (error) { next(error); }
};

export const updateKpiTarget = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(200).json(await kpiService.updateKpiTarget(parseId(req.params.id), req.body)); } catch (error) { next(error); }
};

export const deleteKpiTarget = async (req: Request, res: Response, next: NextFunction) => {
    try { await kpiService.deleteKpiTarget(parseId(req.params.id)); res.status(204).send(); } catch (error) { next(error); }
};

export const setKpiTargetArchived = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const id = parseId(req.params.id);
        const archived = req.body?.archived;
        if (typeof archived !== 'boolean') {
            throw new ApplicationError('VALIDATION_ERROR', 'Archived must be a boolean.', 400);
        }
        await kpiService.setKpiTargetArchived(id, archived);
        res.status(204).send();
    } catch (error) { next(error); }
};

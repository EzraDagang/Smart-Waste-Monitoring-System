import type { NextFunction, Request, Response } from 'express';
import collectionService from '../services/collectionService.js';
import { ApplicationError } from '../utils/applicationError.js';

const invalid = (message: string): never => { throw new ApplicationError('VALIDATION_ERROR', message, 400); };
const text = (value: unknown, label: string): string =>
    typeof value === 'string' && value.trim() ? value.trim() : invalid(`${label} is required.`);
const percentage = (value: unknown, label: string): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : invalid(`${label} must be between 0 and 100.`);

export const getAll = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { search, status } = req.query;
        if ([search, status].some(value => value !== undefined && typeof value !== 'string')) invalid('Invalid filter.');
        if (status && !['Low', 'Moderate', 'High', 'Full'].includes(status as string)) invalid('Invalid status filter.');
        res.json(await collectionService.getAll(search as string | undefined, status as string | undefined));
    } catch (error) { next(error); }
};

export const mine = async (_req: Request, res: Response, next: NextFunction) => {
    try { res.json(await collectionService.getAll()); } catch (error) { next(error); }
};

export const create = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const body = req.body ?? {};
        const capacity = body.capacityLitres;
        if (typeof capacity !== 'number' || !Number.isFinite(capacity) || capacity <= 0) invalid('Capacity must be greater than zero.');
        res.status(201).json(await collectionService.create({
            name: text(body.name, 'Name'), capacityLitres: capacity,
            fillLevel: percentage(body.fillLevel, 'Initial fill level'),
        }));
    } catch (error) { next(error); }
};

export const remove = async (req: Request, res: Response, next: NextFunction) => {
    try { await collectionService.remove(String(req.params.id)); res.status(204).send(); } catch (error) { next(error); }
};

export const updateData = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) invalid('Invalid collection point data.');
        const keys = Object.keys(body);
        if (!keys.length || keys.some(key => !['name', 'capacityLitres'].includes(key))) invalid('Only name and capacityLitres can be updated.');
        const name = body.name === undefined ? undefined : text(body.name, 'Name');
        const capacity = body.capacityLitres;
        if (capacity !== undefined && (typeof capacity !== 'number' || !Number.isFinite(capacity) || capacity <= 0)) invalid('Capacity must be greater than zero.');
        res.json(await collectionService.updateData(String(req.params.id), {
            ...(name !== undefined && { name }),
            ...(capacity !== undefined && { capacityLitres: capacity }),
        }));
    } catch (error) { next(error); }
};

export const updateLevel = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const body = req.body ?? {};
        if (typeof body.readyForCollection !== 'boolean') invalid('Collection readiness is required.');
        if (body.notReadyReason != null && typeof body.notReadyReason !== 'string') invalid('Invalid readiness reason.');
        res.json(await collectionService.updateLevel(String(req.params.id), {
            fillLevel: percentage(body.fillLevel, 'Fill level'), readyForCollection: body.readyForCollection,
            notReadyReason: body.notReadyReason ?? null,
        }));
    } catch (error) { next(error); }
};

export const markCollected = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await collectionService.markCollected(String(req.params.id))); }
    catch (error) { next(error); }
};

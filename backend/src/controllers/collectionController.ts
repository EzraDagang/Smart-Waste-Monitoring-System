import type { NextFunction, Request, Response } from 'express';
import collectionService from '../services/collectionService.js';
import { ApplicationError } from '../utils/applicationError.js';

const invalid = (message: string): never => { throw new ApplicationError('VALIDATION_ERROR', message, 400); };
const text = (value: unknown, label: string): string =>
    typeof value === 'string' && value.trim() ? value.trim() : invalid(`${label} is required.`);
const percentage = (value: unknown, label: string): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : invalid(`${label} must be between 0 and 100.`);

export const list = (req: Request, res: Response, next: NextFunction) => {
    try {
        const { search, status, ptj } = req.query;
        if ([search, status, ptj].some(value => value !== undefined && typeof value !== 'string')) invalid('Invalid filter.');
        if (status && !['Low', 'Moderate', 'High', 'Full'].includes(status as string)) invalid('Invalid status filter.');
        res.json(collectionService.list(search as string | undefined, status as string | undefined, ptj as string | undefined));
    } catch (error) { next(error); }
};

export const mine = (req: Request, res: Response, next: NextFunction) => {
    try { res.json(collectionService.forOwner(req.user?.email ?? '')); } catch (error) { next(error); }
};

export const create = (req: Request, res: Response, next: NextFunction) => {
    try {
        const body = req.body ?? {};
        const capacity = body.capacityLitres;
        if (typeof capacity !== 'number' || !Number.isFinite(capacity) || capacity <= 0) invalid('Capacity must be greater than zero.');
        const ownerEmail = text(body.ownerEmail, 'PTJ email');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) invalid('A valid PTJ email is required.');
        res.status(201).json(collectionService.create({
            name: text(body.name, 'Name'), ptj: text(body.ptj, 'PTJ'), location: text(body.location, 'Location'),
            ownerEmail, capacityLitres: capacity, thresholdPercent: percentage(body.thresholdPercent, 'Threshold'),
            fillLevel: percentage(body.fillLevel, 'Initial fill level'),
        }));
    } catch (error) { next(error); }
};

export const remove = (req: Request, res: Response, next: NextFunction) => {
    try { collectionService.remove(String(req.params.id)); res.status(204).send(); } catch (error) { next(error); }
};

export const updateLevel = (req: Request, res: Response, next: NextFunction) => {
    try {
        const body = req.body ?? {};
        if (typeof body.readyForCollection !== 'boolean') invalid('Collection readiness is required.');
        if (body.notReadyReason != null && typeof body.notReadyReason !== 'string') invalid('Invalid readiness reason.');
        res.json(collectionService.updateLevel(String(req.params.id), {
            fillLevel: percentage(body.fillLevel, 'Fill level'), readyForCollection: body.readyForCollection,
            notReadyReason: body.notReadyReason ?? null,
        }));
    } catch (error) { next(error); }
};

export const markCollected = (req: Request, res: Response, next: NextFunction) => {
    try { res.json(collectionService.markCollected(String(req.params.id))); }
    catch (error) { next(error); }
};

import type { NextFunction, Request, Response } from 'express';
import collectionService from '../services/collectionService.js';
import { ApplicationError } from '../utils/applicationError.js';
import { getSubsById, SubscriptionId } from '../config/realtimeSubscriptions.js';
import { sseService } from '../services/realtime/SSEService.js';

const invalid = (message: string): never => { throw new ApplicationError('VALIDATION_ERROR', message, 400); };
const text = (value: unknown, label: string): string =>
    typeof value === 'string' && value.trim() ? value.trim() : invalid(`${label} is required.`);
const percentage = (value: unknown, label: string): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : invalid(`${label} must be between 0 and 100.`);
const uuid = (value: unknown): string =>
    typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
        ? value : invalid('A valid user ID is required.');
const ptjIds = (value: unknown): string[] | undefined => {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.length > 100) invalid('PTJ assignments must be a list of up to 100 user IDs.');
    const ids = (value as unknown[]).map(uuid);
    if (new Set(ids).size !== ids.length) invalid('Duplicate PTJ assignments are not allowed.');
    return ids;
};

export const getAll = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { search, status } = req.query;
        if ([search, status].some(value => value !== undefined && typeof value !== 'string')) invalid('Invalid filter.');
        if (status && !['Low', 'Moderate', 'High', 'Full'].includes(status as string)) invalid('Invalid status filter.');
        res.json(await collectionService.getAll(search as string | undefined, status as string | undefined));
    } catch (error) { next(error); }
};

export const stream = (_req: Request, res: Response, next: NextFunction) => {
    try {
        sseService.addClient(getSubsById(SubscriptionId.COLLECTION_POINTS).getTopic(), res);
    } catch (error) { next(error); }
};

export const mine = async (req: Request, res: Response, next: NextFunction) => {
    try {
        if (!req.user || !['ptj', 'super_admin'].includes(req.userRole ?? ''))
            throw new ApplicationError('PERMISSION_ERROR', 'Permission error occurred.', 403);
        res.json(req.userRole === 'super_admin'
            ? await collectionService.getAll()
            : await collectionService.getAssigned(req.user.id));
    } catch (error) { next(error); }
};

export const create = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const body = req.body ?? {};
        const capacity = body.capacityLitres;
        if (typeof capacity !== 'number' || !Number.isFinite(capacity) || capacity <= 0) invalid('Capacity must be greater than zero.');
        res.status(201).json(await collectionService.create({
            name: text(body.name, 'Name'), label: text(body.label, 'Label'), capacityLitres: capacity,
            fillLevel: percentage(body.fillLevel, 'Initial fill level'),
            ...(body.userIds !== undefined && { userIds: ptjIds(body.userIds)! }),
        }));
    } catch (error) { next(error); }
};

export const remove = async (req: Request, res: Response, next: NextFunction) => {
    try { await collectionService.remove(String(req.params.id)); res.status(204).send(); } catch (error) { next(error); }
};

export const activate = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await collectionService.activate(String(req.params.id))); } catch (error) { next(error); }
};

export const getDeactivationKpiTargets = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const targets = await collectionService.getDeactivationKpiTargets(String(req.params.id));
        res.set('Cache-Control', 'no-store').json(targets);
    } catch (error) { next(error); }
};

export const deactivate = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await collectionService.deactivate(String(req.params.id))); } catch (error) { next(error); }
};

export const updateData = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) invalid('Invalid collection point data.');
        const keys = Object.keys(body);
        if (!keys.length || keys.some(key => !['name', 'label', 'capacityLitres', 'userIds'].includes(key))) invalid('Only name, label, capacityLitres and userIds can be updated.');
        const name = body.name === undefined ? undefined : text(body.name, 'Name');
        const label = body.label === undefined ? undefined : text(body.label, 'Label');
        const capacity = body.capacityLitres;
        if (capacity !== undefined && (typeof capacity !== 'number' || !Number.isFinite(capacity) || capacity <= 0)) invalid('Capacity must be greater than zero.');
        res.json(await collectionService.updateData(String(req.params.id), {
            ...(name !== undefined && { name }),
            ...(label !== undefined && { label }),
            ...(capacity !== undefined && { capacityLitres: capacity }),
            ...(body.userIds !== undefined && { userIds: ptjIds(body.userIds)! }),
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

export const searchAssignableUsers = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const query = req.query.search;
        if (typeof query !== 'string' || query.length > 100 ||
            (query.trim().length > 0 && query.trim().length < 2)) {
            invalid('Search must be empty or contain 2 to 100 characters.');
        }
        res.json(await collectionService.searchAssignableUsers(query as string));
    } catch (error) { next(error); }
};

export const getAssignments = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await collectionService.getAssignments(String(req.params.id))); }
    catch (error) { next(error); }
};

export const getAllAssignments = async (_req: Request, res: Response, next: NextFunction) => {
    try { res.json(await collectionService.getAllAssignments()); }
    catch (error) { next(error); }
};

export const assignUser = async (req: Request, res: Response, next: NextFunction) => {
    try { res.status(201).json(await collectionService.assignUser(String(req.params.id), uuid(req.body?.userId))); }
    catch (error) { next(error); }
};

export const unassignUser = async (req: Request, res: Response, next: NextFunction) => {
    try { await collectionService.unassignUser(String(req.params.id), uuid(req.params.userId)); res.status(204).send(); }
    catch (error) { next(error); }
};

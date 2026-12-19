import type {NextFunction, Request, Response} from "express";
import { ApplicationError } from "../utils/applicationError.js";
import dataManagementServices from "../services/dataManagementService.js";

export const getSummary = async (req: Request, res: Response, next: NextFunction) => {
    const { year } = req.query;

    try {
        const { categories, breakdowns } = req.query;
        if ((year !== undefined && typeof year !== 'string') ||
            (categories !== undefined && typeof categories !== 'string') ||
            (breakdowns !== undefined && typeof breakdowns !== 'string')) {
            throw new ApplicationError('VALIDATION_ERROR', 'year, categories and breakdowns must be strings', 400);
        }
        let breakdownSelection: unknown;
        if (breakdowns !== undefined) {
            try { breakdownSelection = JSON.parse(breakdowns as string); }
            catch { throw new ApplicationError('VALIDATION_ERROR', 'breakdowns must be valid JSON', 400); }
        }
        const summary = await dataManagementServices.getSummaryByYear(
            year || new Date().getFullYear().toString(),
            categories === undefined ? undefined : categories === '' ? [] : categories.split(','),
            breakdownSelection
        );
        res.json(summary);
    } catch (error: any) {
        next(error);
    }
};

export const getAllData = async (req: Request, res: Response, next: NextFunction) => {
    const page = parseInt(req.query.page as string);
    const pageSize = parseInt(req.query.pageSize as string);
    const filters = req.query.filters ? JSON.parse(req.query.filters as string) : undefined;

    try {
        const result = await dataManagementServices.getAllData(
            !isNaN(page) ? page : undefined,
            !isNaN(pageSize) ? pageSize : undefined,
            filters
        );
        res.json(result);
    } catch (error: any) {
        next(error);
    }
};

export const addData = async (req: Request, res: Response, next: NextFunction) => {
    const performedBy = (req.user?.email) || 'System';

    try {
        const newData = await dataManagementServices.addData(req.body, performedBy);
        res.status(201).json(newData);
    } catch (error: any) {
        next(error);
    }
};

export const addColumn = async (req: Request, res: Response, next: NextFunction) => {
    const performedBy = (req.user?.email) || 'System';

    try {
        await dataManagementServices.addColumn(req.body.colLabel, req.body.colType, req.body.defaultVal, performedBy, req.body.unit);
        res.json(true);
    } catch (error: any) {
        next(error);
    }
};

export const dropColumn = async (req: Request, res: Response, next: NextFunction) => {
    const performedBy = (req.user?.email) || 'System';

    try {
        await dataManagementServices.dropAllowedColumn(req.body.colName, performedBy);
        res.json(true);
    } catch (error: any) {
        next(error);
    }
};

export const updateData = async (req: Request, res: Response, next: NextFunction) => {
    const performedBy = (req.user?.email) || 'System';

    try {
        const updated = await dataManagementServices.updateData(<string>req.params.id, req.body, performedBy);
        res.json(updated);
    } catch (error: any) {
        next(error);
    }
};

export const deleteMultipleData = async (req: Request, res: Response, next: NextFunction) => {
    const performedBy = (req.user?.email) || 'System';

    try {
        const { ids } = req.body;
        await dataManagementServices.deleteMultipleData(ids, performedBy);
        res.status(204).send();
    } catch (error: any) {
        next(error);
    }
};

export const deleteData = async (req: Request, res: Response, next: NextFunction) => {
    const performedBy = (req.user?.email) || 'System';

    try {
        await dataManagementServices.deleteData(<string>req.params.id, performedBy);
        res.status(204).send();
    } catch (error: any) {
        next(error);
    }
};

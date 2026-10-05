import type { NextFunction, Request, Response } from "express";
import submissionAnomalyService from "../services/submissionAnomalyService.js";

export const getAllAnomalies = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const anomalies = await submissionAnomalyService.getAll();
        res.json(anomalies);
    } catch (error: any) {
        next(error);
    }
};

export const getAnomaliesBySubmissionId = async (req: Request, res: Response, next: NextFunction) => {
    const { submissionId } = req.params;

    try {
        const anomalies = await submissionAnomalyService.getBySubmissionId(<string>submissionId);
        res.json(anomalies);
    } catch (error: any) {
        next(error);
    }
};

export const updateAnomaly = async (req: Request, res: Response, next: NextFunction) => {
    const performedBy = (req.user?.email) || 'System';
    const { id } = req.params;

    try {
        const updated = await submissionAnomalyService.update(parseInt(<string>id), req.body, performedBy);
        res.json(updated);
    } catch (error: any) {
        next(error);
    }
};

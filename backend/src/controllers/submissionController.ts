import type { Request, Response, NextFunction } from "express";
import submissionServices from "../services/submissionService.js";

export const updateStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const id = req.params.id as string;
        const { status } = req.body;
        const performedBy = req.headers['x-user-email'] as string || 'System';

        const result = await submissionServices.updateStatus(id, status, performedBy);

        res.status(200).json(result);
    } catch (error: any) {
        next(error);
    }
};

export const submitData = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const submissionData = req.body;
        const performedBy = req.headers['x-user-email'] as string || 'System';

        const result = await submissionServices.submitData(submissionData, performedBy);

        res.status(200).json(result);
    } catch (error: any) {
        next(error);
    }
};

export const getAllSubmissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { submitted_by } = req.query;

        const submissions = await submissionServices.getAllSubmissions(submitted_by as string);

        res.status(200).json(submissions);
    } catch (error: any) {
        next(error);
    }
};

export const getPendingSubmissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const submissions = await submissionServices.getPendingSubmissions();

        res.status(200).json(submissions);
    } catch (error: any) {
        next(error);
    }
};

export const getBatchSubmissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const batchId = req.params.batchId as string;

        const submissions = await submissionServices.getBatchSubmissions(batchId);

        res.status(200).json(submissions);
    } catch (error: any) {
        next(error);
    }
};

export const getSubmissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const id = req.params.id as string;

        const submission = await submissionServices.getSubmissions(id);

        res.status(200).json(submission);
    } catch (error: any) {
        next(error);
    }
};

import type {RequestHandler} from 'express';
import {reportConfig} from '../config/reportConfig.js';
import {ApplicationError} from '../utils/applicationError.js';

// Upload validation also renders a full document and shares the worker budget.
let active = 0;
export const reportGenerationGuard: RequestHandler = (_req, res, next) => {
    if (active >= reportConfig.maxJobs)
        return next(new ApplicationError('REPORT_BUSY', 'Report processing is busy. Please try again shortly.', 429));
    active++;
    res.locals.reportSignal.addEventListener('abort', () => active--, {once: true});
    next();
};

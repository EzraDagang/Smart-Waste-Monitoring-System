import type {Request, Response, NextFunction} from 'express';
import { logController, LogLevels } from '../utils/logger.js';
import {ApplicationError} from "../utils/applicationError.js";

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
    const appError = ApplicationError.fromCaughtError(err, "An unexpected error occurred.");

    logController(
        req,
        res,
        appError.statusCode >= 500 ? LogLevels.ERROR : LogLevels.WARN,
        `Error caught: ${appError.message}`,
        undefined,
        { errorType: appError.errorType }
    );

    res.status(appError.statusCode).json({
        success: false,
        code: appError.errorType,
        message: appError.message,
        ...(process.env.NODE_ENV === 'development' && { details: appError.details })
    });

    next()
};
import type {NextFunction, Request, Response} from 'express';
import {logController, LogLevels} from '../utils/logger.js';

export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
    const startTime = Date.now();
    const capturedBaseUrl = req.baseUrl;
    const capturedPath = req.path;
    logController(req, res, LogLevels.INFO, `Incoming ${req.method} request to ${req.originalUrl}`);
    // Triggered the exact millisecond Express finishes sending the response
    res.on('finish', () => {
        const durationMs = Date.now() - startTime;

        let level = LogLevels.INFO;
        if (res.statusCode >= 500) level = LogLevels.ERROR;
        else if (res.statusCode >= 400) level = LogLevels.WARN;

        logController(req, res, level, "HTTP Request Completed", durationMs, undefined, capturedBaseUrl, capturedPath);
    });

    next();
};
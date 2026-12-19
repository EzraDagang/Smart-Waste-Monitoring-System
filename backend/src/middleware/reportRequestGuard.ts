import type {RequestHandler} from 'express';
import {reportConfig} from '../config/reportConfig.js';
import {ApplicationError} from '../utils/applicationError.js';

const active = new Set<string>();
const attempts = new Map<string, number>();
export const reportRequestGuard: RequestHandler = (req, res, next) => {
    const id = req.user!.id;
    const count = attempts.get(id) ?? 0;
    if (active.has(id) || count >= reportConfig.requestsPerMinute)
        return next(new ApplicationError('REPORT_RATE_LIMIT', 'Please wait before trying another report request.', 429));
    if (!count) setTimeout(() => attempts.delete(id), 60_000).unref();
    attempts.set(id, count + 1);
    active.add(id);
    const controller = new AbortController();
    res.locals.reportSignal = controller.signal;
    const release = () => {
        res.off('finish', release);
        res.off('close', release);
        active.delete(id);
        controller.abort();
    };
    res.once('finish', release);
    res.once('close', release);
    next();
};

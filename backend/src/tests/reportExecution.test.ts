import {EventEmitter} from 'node:events';
import {expect, it, vi} from 'vitest';
import {inspectReportJob} from '../services/reportExecutionService.js';
import {reportRequestGuard} from '../middleware/reportRequestGuard.js';
import {reportGenerationGuard} from '../middleware/reportGenerationGuard.js';
import type {Request, Response} from 'express';

const terminate = vi.hoisted(() => vi.fn());
vi.mock('../utils/logger.js', () => ({}));
vi.mock('node:worker_threads', () => ({Worker: class extends EventEmitter {terminate = terminate;}}));

it('stops an active worker on cancellation and timeout', async () => {
    const controller = new AbortController();
    const job = inspectReportJob(Buffer.alloc(1), controller.signal);
    controller.abort();
    await expect(job).rejects.toMatchObject({statusCode: 499});
    const timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
    try {
        await expect(inspectReportJob(Buffer.alloc(1), new AbortController().signal))
            .rejects.toMatchObject({statusCode: 504});
        expect(terminate).toHaveBeenCalledTimes(2);
    } finally {
        timer.mockRestore();
    }
});

it('limits concurrent requests and releases capacity once on finish or disconnect', () => {
    function attempt(id: string) {
        const req = {user: {id}} as Request;
        const res = Object.assign(new EventEmitter(), {locals: {}}) as Response;
        const next = vi.fn();
        reportRequestGuard(req, res, error => error ? next(error) : reportGenerationGuard(req, res, next));
        return {res, next};
    }
    const a = attempt('a');
    expect(attempt('a').next).toHaveBeenCalledWith(expect.objectContaining({statusCode: 429}));
    const b = attempt('b');
    const busy = attempt('c');
    expect(busy.next).toHaveBeenCalledWith(expect.objectContaining({statusCode: 429}));
    busy.res.emit('finish');
    a.res.emit('finish');
    a.res.emit('close');
    const retry = attempt('c');
    expect(retry.next).toHaveBeenCalledWith();
    retry.res.emit('close');
    b.res.emit('close');
});

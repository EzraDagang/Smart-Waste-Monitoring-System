import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import service from '../../services/AIService.js';
import { supabaseClient } from '../../config/databaseConnection.js';
import { ApplicationError } from '../../utils/applicationError.js';

vi.mock('../../config/databaseConnection.js', () => ({ supabaseClient: { from: vi.fn() } }));
vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(), LogLevels: { DEBUG: 'DEBUG', INFO: 'INFO', WARN: 'WARN', ERROR: 'ERROR' },
}));

const endpoint = 'http://127.0.0.1:8000/api/anomaly-detection/';
const failure = new Error('network failed');
const approved = { date: '2026-01-01', wet_waste_mix: 0, dry_waste_landscape: null, main_collection_area: null, secret: 'exclude' };

function database(result: unknown) {
    const q = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn() };
    q.select.mockReturnValue(q);
    q.eq.mockReturnValue(q);
    q.order.mockReturnValue(q);
    q.limit.mockResolvedValue(result);
    vi.mocked(supabaseClient.from).mockReturnValue(q as never);
    return q;
}

function response(ok: boolean, result: unknown, status = 500) {
    return { ok, status, statusText: 'Bad Gateway', json: vi.fn().mockResolvedValue(result) } as unknown as Response;
}

beforeEach(() => { vi.resetAllMocks(); vi.stubGlobal('fetch', vi.fn()); });
afterEach(() => vi.unstubAllGlobals());

describe('AIService', () => {
    it('TC-01: Fetches up to 3000 approved records and sends only allowed training fields', async () => {
        const q = database({ data: [approved], error: null });
        vi.mocked(fetch).mockResolvedValueOnce(response(true, { task_id: 'job-1' }));
        await expect(service.trainAnomalyDetectionModel()).resolves.toEqual({ task_id: 'job-1' });
        expect(supabaseClient.from).toHaveBeenCalledWith('waste_submissions');
        expect(q.select).toHaveBeenCalledWith('*', { count: 'exact' });
        expect(q.eq).toHaveBeenCalledWith('status', 'Approved');
        expect(q.order).toHaveBeenCalledWith('date', { ascending: false });
        expect(q.limit).toHaveBeenCalledWith(3000);
        const [url, options] = vi.mocked(fetch).mock.calls[0]!;
        expect(url).toBe(endpoint + 'train');
        expect(options).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'application/json' } });
        const [payload] = JSON.parse(options!.body as string);
        expect(payload).not.toHaveProperty('secret');
        expect(payload).toMatchObject({ date: approved.date, wet_waste_mix: 0, dry_waste_landscape: 0, main_collection_area: '' });
        expect(Object.keys(payload)).toHaveLength(14);
    });

    it('TC-02: An empty approved dataset is sent as an empty array', async () => {
        database({ data: [], error: null });
        vi.mocked(fetch).mockResolvedValueOnce(response(true, { status: 'queued' }));
        await service.trainAnomalyDetectionModel();
        expect(JSON.parse(vi.mocked(fetch).mock.calls[0]![1]!.body as string)).toEqual([]);
    });

    it.each([{ data: null, error: null }, { data: null, error: failure }])('TC-03: Missing training data/error rejects before HTTP request', async result => {
        database(result);
        await expect(service.trainAnomalyDetectionModel()).rejects.toThrow('Failed to fetch waste data');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('TC-04: A rejected database query propagates before HTTP request', async () => {
        const q = database({ data: null, error: null });
        q.limit.mockRejectedValueOnce(failure);
        await expect(service.trainAnomalyDetectionModel()).rejects.toBe(failure);
        expect(fetch).not.toHaveBeenCalled();
    });

    it('TC-05: Training HTTP errors use the external response details', async () => {
        database({ data: [approved], error: null });
        vi.mocked(fetch).mockResolvedValueOnce(response(false, { code: 'UNAVAILABLE', message: 'training unavailable' }, 503));
        await expect(service.trainAnomalyDetectionModel()).rejects.toMatchObject({
            errorType: 'UNAVAILABLE', statusCode: 503, message: 'training unavailable',
        });
    });

    it('TC-11: Malformed training error body falls back to response statusText', async () => {
        database({ data: [], error: null });
        vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 502, statusText: 'Bad Gateway',
            json: vi.fn().mockRejectedValue(new Error('invalid JSON')) } as unknown as Response);
        await expect(service.trainAnomalyDetectionModel()).rejects.toMatchObject({ statusCode: 502, message: 'Bad Gateway' });
    });

    it.each(['network', 'invalid JSON'])('TC-06: Training %s failures propagate as ApplicationError', async mode => {
        database({ data: [], error: null });
        if (mode === 'network') vi.mocked(fetch).mockRejectedValueOnce(failure);
        else vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json: vi.fn().mockRejectedValue(failure) } as unknown as Response);
        await expect(service.trainAnomalyDetectionModel()).rejects.toBeInstanceOf(ApplicationError);
    });

    it('TC-07: Analyze POST sends the supplied payload unchanged and returns the result', async () => {
        const input = [{ id: 'x', wet_waste_mix: 0 }];
        const result = [{ id: 'x', is_anomaly: false, anomalies: [] }];
        vi.mocked(fetch).mockResolvedValueOnce(response(true, result));
        await expect(service.analyzeData(input)).resolves.toBe(result);
        expect(fetch).toHaveBeenCalledExactlyOnceWith(endpoint + 'analyze', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
            signal: expect.any(AbortSignal),
        });
        expect(supabaseClient.from).not.toHaveBeenCalled();
    });

    it.each([[], null])('TC-08: Analyze passes through %j payloads', async input => {
        vi.mocked(fetch).mockResolvedValueOnce(response(true, []));
        await service.analyzeData(input);
        expect(vi.mocked(fetch).mock.calls[0]![1]!.body).toBe(JSON.stringify(input));
    });

    it('TC-09: Analyze HTTP errors preserve the upstream status and message', async () => {
        vi.mocked(fetch).mockResolvedValueOnce(response(false, { code: 'BAD_REQUEST', message: 'invalid metrics' }, 422));
        await expect(service.analyzeData([])).rejects.toMatchObject({
            errorType: 'BAD_REQUEST', statusCode: 422, message: 'invalid metrics',
        });
    });

    it('TC-12: Analyze HTTP errors with no message use the service fallback', async () => {
        vi.mocked(fetch).mockResolvedValueOnce(response(false, {}, 400));
        await expect(service.analyzeData([])).rejects.toMatchObject({
            statusCode: 400, message: 'Unexpected error occurred when queueing task to analyzing new data',
        });
    });

    it.each(['network', 'invalid JSON'])('TC-10: Analyze %s failures propagate as ApplicationError', async mode => {
        if (mode === 'network') vi.mocked(fetch).mockRejectedValueOnce(failure);
        else vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json: vi.fn().mockRejectedValue(failure) } as unknown as Response);
        await expect(service.analyzeData([])).rejects.toBeInstanceOf(ApplicationError);
    });

    it.each([
        ['training', null], ['analyze', { unexpected: true }],
    ] as const)('TC-13: %s should reject a malformed successful response', async (method, body) => {
        if (method === 'training') database({ data: [], error: null });
        vi.mocked(fetch).mockResolvedValueOnce(response(true, body));
        const request = method === 'training' ? service.trainAnomalyDetectionModel() : service.analyzeData([]);
        await expect(request).rejects.toBeInstanceOf(ApplicationError);
    });

    it.each(['training', 'analyze'] as const)('TC-14: %s should provide a timeout/abort signal to the AI request', async method => {
        if (method === 'training') database({ data: [], error: null });
        vi.mocked(fetch).mockResolvedValueOnce(response(true, method === 'training' ? { status: 'queued' } : []));
        if (method === 'training') await service.trainAnomalyDetectionModel();
        else await service.analyzeData([]);
        const [, options] = vi.mocked(fetch).mock.calls[0]!;
        expect(options?.signal).toBeInstanceOf(AbortSignal);
    });
});

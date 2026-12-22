import express from 'express';
import { once } from 'node:events';
import type { Server } from 'node:http';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import router from '../../routes/aiAssistantRouter.js';
import { requestLogger } from '../../middleware/requestLogger.js';
import type { AssistantResponse } from '../../types/aiAssistant.js';

const { database, log } = vi.hoisted(() => ({ database: vi.fn(), log: vi.fn() }));
vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(), logController: (_req: unknown, _res: unknown, _level: unknown, message: string) => log(message),
    LogLevels: { INFO: 'info', ERROR: 'error', WARN: 'warn' },
}));
vi.mock('../../config/databaseConnection.js', async () => {
    const { drizzle } = await import('drizzle-orm/pg-proxy');
    const tx = drizzle(database);
    const supabaseClient = {
        auth: { getUser: async (token: string) => ({ data: { user: token === 'expired' ? null : { id: token } } }) },
        from: () => ({ select: () => ({ eq: (_field: string, id: string) => ({
            single: async () => ({ data: { role: id.split('-')[0] } }),
        }) }) }),
    };
    return { supabaseClient, db: { transaction: (callback: (client: typeof tx) => unknown) => callback(tx) } };
});

const httpFetch = globalThis.fetch;
const gemini = vi.fn<typeof fetch>();
let server: Server;
let endpoint: string;
let user = 0;
const question = 'Landfill waste in 2025';
const period = { kind: 'year', year: 2025 };
const scope = { metric: 'wasteToLandfill', period };
const aggregation = { method: 'sum' };
const summary = { name: 'getWasteSummary', args: { scope, aggregation } };
const areaSummary = { name: summary.name, args: { scope: { ...scope, collectionArea: 'FSKTM' }, aggregation } };
const unsupported = { name: 'handleUnsupportedRequest', args: { reason: 'forecast' } };

beforeAll(async () => {
    server = express().use(requestLogger).use('/api/ai-assistant', router).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing local test address');
    endpoint = 'http://127.0.0.1:' + address.port + '/api/ai-assistant/query';
});
afterAll(async () => {
    server.close();
    await once(server, 'close');
});
beforeEach(() => {
    user++;
    log.mockClear();
    database.mockReset().mockResolvedValue({ rows: [] });
    vi.stubGlobal('fetch', gemini.mockReset());
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('GEMINI_API_KEY', 'private-key');
    vi.stubEnv('GEMINI_MODEL', 'gemini-test');
    vi.stubEnv('GOOGLE_API_KEY', undefined);
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

function providerResponse(...calls: unknown[]) {
    return Response.json({ candidates: [{ finishReason: 'STOP',
        content: { role: 'model', parts: calls.map(functionCall => ({ functionCall })) },
    }] });
}

async function post(body: unknown = { question }, token = 'admin-' + user, query = '') {
    const response = await httpFetch(endpoint + query, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    expect(response.headers.get('cache-control')).toBe('no-store');
    const data: AssistantResponse = await response.json();
    if (!response.ok) {
        expect(data).toEqual({ success: false, status: 'ERROR', code: expect.any(String), message: expect.any(String) });
        expect(JSON.stringify(data)).not.toMatch(/private|SELECT|stack|waste_submissions/);
    }
    return { status: response.status, data };
}

describe('assistant HTTP boundary', () => {
    it.each([['', 401], ['expired', 401], ['ptj', 403], ['truck_driver', 403]] as const)(
        'rejects missing, expired or nonstaff credentials (%s)', async (token, status) => {
            expect((await post({ question }, token)).status).toBe(status);
            expect(gemini).not.toHaveBeenCalled();
            expect(database).not.toHaveBeenCalled();
        });

    it('rejects malformed, empty, oversized and untrusted inputs before interpretation', async () => {
        for (const body of ['{"private":', 'null', [], {}, { question: 42 }, { question: ' ' }, { question: 'a'.repeat(2001) },
            { question, user: { id: 'private' } }, { question, userRole: 'admin' }, { question, previous: summary },
            { question, calls: [summary] }, { question, conversationId: 1 }]) {
            expect((await post(body)).status).toBe(400);
        }
        expect((await post({ question: 'a'.repeat(17_000) })).status).toBe(413);
        expect((await post({ question }, 'admin', '?question=private')).status).toBe(400);
        expect(JSON.stringify(log.mock.calls)).not.toContain('private');
        expect(gemini).not.toHaveBeenCalled();
        expect(database).not.toHaveBeenCalled();
    });

    it('returns ordered compound evidence for super admins from one Gemini request', async () => {
        const composition = { name: 'getWasteComposition', args: { scope: { period }, categories: ['wetWaste', 'dryWaste'] } };
        gemini.mockResolvedValueOnce(providerResponse(areaSummary, summary, composition));
        database.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [['Faculty (FSKTM)']] })
            .mockResolvedValueOnce({ rows: [['2025-02-03', null, '1', '12345', '12345', '12345', false]] })
            .mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [['3', ['100', '300'], false]] });
        const result = await post({ question: 'FSKTM and overall landfill totals and wet/dry shares in 2025' }, 'super_admin-1');
        expect(result).toMatchObject({ status: 200, data: {
            success: true, status: 'SUCCESS', model: 'gemini-test', generatedAt: expect.any(String),
            analyses: [
                { ...areaSummary, message: expect.stringMatching(/Faculty .*123\.45 kg/), result: {
                    status: 'SUCCESS', filters: { collectionArea: 'Faculty (FSKTM)' }, recordCount: 1,
                    submissionStatus: 'Approved', fetchedAt: expect.any(String), period: { timeZone: 'Asia/Kuala_Lumpur' },
                } },
                { ...summary, result: { status: 'NO_DATA', result: null }, visualisation: { type: 'NONE', rows: [] } },
                { ...composition, result: { denominator: 4 }, visualisation: { type: 'BAR', rows: [
                    { label: 'Wet waste mix', value: 1, percentage: 25 },
                    { label: 'Dry landscape waste', value: 3, percentage: 75 },
                ] } },
            ],
        } });
        expect(gemini).toHaveBeenCalledTimes(1);
        expect(String(gemini.mock.calls[0]![1]?.body)).not.toMatch(/super_admin-1|12345|123\.45/);
        expect(JSON.stringify(log.mock.calls)).not.toContain('FSKTM');
    });

    it('keeps an all-missing batch distinct from a successful calculation', async () => {
        gemini.mockResolvedValueOnce(providerResponse(summary));
        expect(await post()).toMatchObject({ status: 200, data: {
            status: 'NO_DATA', analyses: [{ result: { status: 'NO_DATA' }, message: expect.stringMatching(/No matching/) }],
        } });
    });

    it('retains ambiguous entity options and the pending tool', async () => {
        gemini.mockResolvedValueOnce(providerResponse(areaSummary));
        const matches = ['Faculty (FSKTM)', 'Annex (FSKTM)'];
        database.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: matches.map(area => [area]) });
        expect(await post({ question: 'FSKTM in 2025' })).toMatchObject({ status: 200, data: {
            status: 'CLARIFICATION_REQUIRED', matches, pending: areaSummary, message: expect.stringMatching(/Faculty.*Annex/),
        } });
    });

    it('uses structured clarification and unsupported reasons without querying records', async () => {
        const clarify = { name: 'requestClarification', args: { fields: ['period', 'per'], known: { metric: 'foodWaste' } } };
        gemini.mockResolvedValueOnce(providerResponse(clarify)).mockResolvedValueOnce(providerResponse(unsupported));
        expect((await post({ question: 'Average food waste?' })).data).toMatchObject({
            status: 'CLARIFICATION_REQUIRED', call: clarify, message: expect.stringMatching(/reporting period.*per submission/),
        });
        expect((await post({ question: 'Predict waste.' })).data).toMatchObject({
            status: 'UNSUPPORTED', call: unsupported, message: expect.stringMatching(/forecast.*trends/),
        });
        expect(database).not.toHaveBeenCalled();
    });

    it('shows the configured KPI and signed difference from its current target', async () => {
        gemini.mockResolvedValueOnce(providerResponse({ name: 'getKpiPerformance', args: { title: 'Annual count' } }));
        const target = ['1', '2024-01-01T00:00:00Z', 'Annual count', '3', 'submissions', '2025-01-01',
            '2025-12-31', 'Waste', null, 'count', null, null, 'On Track'];
        database.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [target] })
            .mockResolvedValueOnce({ rows: [['2025-02-01', '2', '2', '2']] });
        expect((await post({ question: 'Annual count KPI?' })).data).toMatchObject({
            status: 'SUCCESS', analyses: [{
                message: expect.stringContaining('1 submission below target'),
                warnings: [expect.stringMatching(/current KPI definition/)],
                visualisation: { type: 'LINE', rows: [{ value: 2, target: 3, achieved: false }] },
                calculationDetails: [{ inputs: { value: 2, target: 3 }, result: -1 }],
            }],
        });
    });

    it('distinguishes individual threshold matches from the truncated response', async () => {
        gemini.mockResolvedValueOnce(providerResponse({ name: 'filterWasteByThreshold', args: {
            scope, options: { applyTo: 'submission', threshold: { operator: 'gt', value: 1 } },
        } }));
        database.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [['120', '101', false]] })
            .mockResolvedValueOnce({ rows: Array.from({ length: 100 }, (_, i) => ['id' + i, '2025-01-01', 'A', '150']) });
        expect((await post()).data).toMatchObject({ status: 'SUCCESS', analyses: [{
            message: expect.stringMatching(/per submission above 1 kg.*101 of 120/),
            warnings: ['Showing the first 100 of 101 matches.'], result: { truncated: true, matchedCount: 101 },
        }] });
    });

    it.each([[429, 429, 'LLM_RATE_LIMIT'], [504, 504, 'LLM_TIMEOUT'], [500, 503, 'LLM_UNAVAILABLE']] as const)(
        'sanitizes provider failures (%i) and releases the active slot', async (code, status, expected) => {
            gemini.mockResolvedValueOnce(Response.json({ error: { message: 'private', code } }, { status: code }))
                .mockResolvedValueOnce(providerResponse(unsupported));
            expect(await post()).toMatchObject({ status, data: { code: expected } });
            expect((await post()).status).toBe(200);
            expect(gemini).toHaveBeenCalledTimes(2);
            expect(database).not.toHaveBeenCalled();
        });

    it('rejects missing configuration, invalid model output and invalid date ranges', async () => {
        gemini.mockResolvedValueOnce(providerResponse({ name: 'private', args: {} }))
            .mockResolvedValueOnce(providerResponse({ name: summary.name, args: { aggregation, scope: {
                ...scope, period: { kind: 'range', startDate: '2025-02-01', endDate: '2025-01-01' },
            } } }));
        expect(await post()).toMatchObject({ status: 502, data: { code: 'INVALID_TOOL_CALL' } });
        expect(await post()).toMatchObject({ status: 400, data: { code: 'VALIDATION_ERROR' } });
        vi.stubEnv('GEMINI_API_KEY', '');
        expect(await post()).toMatchObject({ status: 503, data: { code: 'LLM_NOT_CONFIGURED' } });
        expect(database).not.toHaveBeenCalled();
    });

    it('reports unknown collection areas and configured KPI titles', async () => {
        gemini.mockResolvedValueOnce(providerResponse(areaSummary))
            .mockResolvedValueOnce(providerResponse({ name: 'getKpiPerformance', args: { title: 'Missing' } }));
        expect(await post({ question: 'FSKTM in 2025' })).toMatchObject({ status: 400, data: { code: 'UNKNOWN_COLLECTION_AREA' } });
        expect(await post({ question: 'Missing KPI' })).toMatchObject({ status: 404, data: { code: 'NOT_FOUND' } });
    });

    it('hides query diagnostics and distinguishes timeouts from invalid records', async () => {
        gemini.mockImplementation(async () => providerResponse(summary));
        database.mockRejectedValueOnce(new Error('private SELECT'))
            .mockRejectedValueOnce(Object.assign(new Error('private timeout'), { code: '57014' }))
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [['2025-02-03', null, '1', null, null, null, true]] });
        expect(await post()).toMatchObject({ status: 500, data: { code: 'ASSISTANT_FAILED' } });
        expect(await post()).toMatchObject({ status: 504, data: { code: 'ASSISTANT_TIMEOUT' } });
        expect(await post()).toMatchObject({ status: 422, data: { code: 'INVALID_ANALYTICS_DATA' } });
        expect(JSON.stringify(log.mock.calls)).not.toContain('private');
    });

    it('allows one active request per authenticated user', async () => {
        const pending = Promise.withResolvers<Response>();
        gemini.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(providerResponse(unsupported));
        const first = post();
        try {
            await vi.waitFor(() => expect(gemini).toHaveBeenCalledOnce());
            expect(await post()).toMatchObject({ status: 429, data: { code: 'ASSISTANT_RATE_LIMIT' } });
            expect((await post({ question }, 'admin-other')).status).toBe(200);
        } finally {
            pending.resolve(providerResponse(unsupported));
            expect((await first).status).toBe(200);
        }
        expect(gemini).toHaveBeenCalledTimes(2);
    });

    it('rejects the eleventh question before Gemini and resets after one minute', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        try {
            gemini.mockImplementation(async () => providerResponse(unsupported));
            for (let i = 0; i < 10; i++) expect((await post()).status).toBe(200);
            expect(await post()).toMatchObject({ status: 429, data: { code: 'ASSISTANT_RATE_LIMIT' } });
            expect(gemini).toHaveBeenCalledTimes(10);
            vi.advanceTimersByTime(60_000);
            expect((await post()).status).toBe(200);
        } finally {
            vi.useRealTimers();
        }
    });
});

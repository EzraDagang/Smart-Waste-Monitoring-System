import express from 'express';
import { once } from 'node:events';
import type { Server } from 'node:http';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import router from '../../routes/aiAssistantRouter.js';
import { requestLogger } from '../../middleware/requestLogger.js';
import type { AssistantResponse } from '../../types/aiAssistant.js';
import * as historyStore from '../../services/conversationStore.js';
import { ApplicationError } from '../../utils/applicationError.js';

import configService from '../../services/configService.js';

vi.mock('../../services/configService.js', () => ({ default: { getConfig: vi.fn() } }));
vi.mock('../../services/conversationStore.js', () => ({
    loadContext: vi.fn(), appendTurn: vi.fn(), loadRerun: vi.fn(), listConversations: vi.fn(), conversationHistory: vi.fn(),
}));
const conversationId = '9dae3ae8-4e69-489b-be90-eb5093682751';
const messageId = 'a840e8aa-36fb-4049-adb5-903e9aa2dbc2';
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
const period = { kind: 'year', year: 2025 } as const;
const scope = { metric: 'wasteToLandfill', period };
const aggregation = { method: 'sum' };
const summary = { name: 'getWasteSummary', args: { scope, aggregation } };
const areaSummary = { name: summary.name, args: { scope: { ...scope, collectionArea: 'FSKTM' }, aggregation } };
const unsupported = { name: 'handleUnsupportedRequest', args: { reason: 'forecast' } };
const unavailable = { name: 'handleUnsupportedRequest', args: { reason: 'unsupportedAnalysis' } };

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
    vi.resetAllMocks();
    vi.mocked(configService.getConfig).mockResolvedValue(['admin', 'super_admin'].map(value => ({
        value, permissions: ['AI Assistant'],
    })));
    vi.mocked(historyStore.appendTurn).mockResolvedValue({ conversationId, messageId, turn: 1, rerunOf: null });
    vi.mocked(historyStore.loadContext).mockResolvedValue({ id: conversationId, turnCount: 1, context: null });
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

async function post(body: unknown = { question }, token = 'admin-' + user, query = '', path = endpoint) {
    const response = await httpFetch(path + query, {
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

    it('denies staff with only Dashboard access', async () => {
        vi.mocked(configService.getConfig).mockResolvedValue([{ value: 'admin', permissions: ['Dashboard'] }]);
        expect((await post()).status).toBe(403);
        expect(gemini).not.toHaveBeenCalled();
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

    it.each([
        ['What was the median food waste per submission in 2025?', /median.*average, minimum or maximum/],
        ['What was the standard deviation of monthly food waste?', /standard deviation.*per month/],
        ['What is the correlation between food waste and landfill waste?', /correlation.*monthly trend/],
        ['Show the skewness of food waste weights in 2025', /analysis.*waste total.*comparison/],
    ] as const)('explains unavailable descriptive analysis and offers alternatives for %s', async (text, message) => {
        gemini.mockResolvedValueOnce(providerResponse(unavailable));
        const response = await post({ question: text });
        expect(response).toMatchObject({ status: 200, data: {
            success: true, status: 'UNSUPPORTED', call: unavailable, message: expect.stringMatching(message),
        } });
        expect(response.data).not.toHaveProperty('analyses');
        expect(historyStore.appendTurn).toHaveBeenCalledOnce();
        expect(vi.mocked(historyStore.appendTurn).mock.lastCall![4]).toBeNull();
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
            const attempts = code === 429 ? 1 : 2;
            for (let i = 0; i < attempts; i++) {
                gemini.mockResolvedValueOnce(Response.json({ error: { message: 'private', code } }, { status: code }));
            }
            gemini.mockResolvedValueOnce(providerResponse(unsupported));
            expect(await post()).toMatchObject({ status, data: { code: expected } });
            expect(historyStore.appendTurn).not.toHaveBeenCalled();
            expect((await post()).status).toBe(200);
            expect(gemini).toHaveBeenCalledTimes(attempts + 1);
            expect(database).not.toHaveBeenCalled();
        });

    it('recovers from one provider failure without duplicating analytics or saved messages', async () => {
        gemini.mockResolvedValueOnce(Response.json({ error: { code: 503 } }, { status: 503 }))
            .mockResolvedValueOnce(providerResponse(summary));
        expect((await post()).status).toBe(200);
        expect(gemini).toHaveBeenCalledTimes(2);
        expect(historyStore.appendTurn).toHaveBeenCalledOnce();
        expect(database).toHaveBeenCalledTimes(2);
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

describe('conversation HTTP boundary', () => {
    const conversationsUrl = () => endpoint.replace(/query$/, 'conversations');
    const messagesUrl = () => conversationsUrl() + '/' + conversationId + '/messages';
    const rerunUrl = () => messagesUrl() + '/' + messageId + '/rerun';
    const headers = { Authorization: 'Bearer admin-owner' };
    const saved = { model: 'original-model', status: 'SUCCESS', analyses: [{ ...summary, result: { private: 123 } }] };

    const comparisonPrompt = 'Which waste category would you like to compare, and between which two reporting periods?';
    it.each([false, true])('combines repeated comparison prompts with prior trend = %s', async continued => {
        const trend = { name: 'getWasteTrend', args: { scope: { metric: 'foodWaste', period },
            aggregation: { method: 'sum' }, interval: 'month' } } as const;
        vi.mocked(historyStore.loadContext).mockResolvedValue({ id: conversationId, turnCount: 1, context: trend });
        for (const fields of [
            ['baselinePeriod', 'comparisonPeriod', 'metric'],
            ['metric', 'baselinePeriod', 'comparisonPeriod', 'aggregation'],
            ['period', 'metric', 'metric'],
        ]) {
            gemini.mockResolvedValueOnce(providerResponse({ name: 'requestClarification', args: { fields } }));
            const response = await post({ question: 'compare question', ...(continued && { conversationId }) });
            expect(response.data).toMatchObject({ status: 'CLARIFICATION_REQUIRED', message: comparisonPrompt +
                (fields.includes('aggregation') ? ' Do you want a total, count, average, minimum or maximum?' : '') });
            const input = JSON.parse(String(gemini.mock.lastCall![1]?.body)).contents[0].parts[0].text;
            expect(JSON.parse(input).previous).toEqual(continued ? trend : undefined);
        }
        expect(database).not.toHaveBeenCalled();
    });

    it('keeps both years through an unrecognised category and a category-only correction', async () => {
        const known = { period: { kind: 'range', startDate: '2022-01-01', endDate: '2025-12-31' } };
        gemini.mockResolvedValueOnce(providerResponse({ name: 'requestClarification', args: { fields: ['period', 'metric'] } }))
            .mockResolvedValueOnce(providerResponse({ name: 'requestClarification', args: { fields: ['metric'], known } }))
            .mockResolvedValueOnce(providerResponse(summary));
        function continueFromLastTurn(turnCount: number) {
            const context = vi.mocked(historyStore.appendTurn).mock.lastCall![4];
            vi.mocked(historyStore.loadContext).mockResolvedValue({ id: conversationId, turnCount, context });
            return context;
        }
        expect((await post({ question: 'compare waste' })).data).toMatchObject({ message: comparisonPrompt });
        continueFromLastTurn(1);
        expect((await post({ conversationId, question: '2022 - 2025. anaerobic respiration' })).data)
            .toMatchObject({ status: 'CLARIFICATION_REQUIRED', message: 'Which waste category should I use?' });
        const previous = continueFromLastTurn(2);
        expect(previous).toMatchObject({ args: { fields: ['metric'], comparisonYears: { baseline: 2022, comparison: 2025 } } });
        expect(previous).not.toHaveProperty('args.known.period');
        expect(database).not.toHaveBeenCalled();
        database.mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [['2022-01-01', null, '1', '1000', '1000', '1000', false]] })
            .mockResolvedValueOnce({ rows: [['2025-01-01', null, '1', '1200', '1200', '1200', false]] });
        const result = await post({ conversationId, question: 'anaerobic digestion' });
        const input = JSON.parse(String(gemini.mock.lastCall![1]?.body)).contents[0].parts[0].text;
        expect(JSON.parse(input).previous).toEqual(previous);
        expect(result.data).toMatchObject({ status: 'SUCCESS', analyses: [{ name: 'compareWaste', args: {
            baseline: { metric: 'foodWasteAnaerobic', period: { kind: 'year', year: 2022 } },
            comparison: { metric: 'foodWasteAnaerobic', period },
        }, result: { change: { percentageChange: 20 } } }] });
    });

    it('starts fresh on omission and stores one validated call alongside the complete snapshot', async () => {
        gemini.mockResolvedValueOnce(providerResponse(summary));
        const response = await post();
        expect(response.data).toMatchObject({ conversationId, messageId, turn: 1, rerunOf: null });
        expect(historyStore.loadContext).not.toHaveBeenCalled();
        expect(historyStore.appendTurn).toHaveBeenCalledWith(
            expect.objectContaining({ userRole: 'admin' }), undefined, question,
            expect.objectContaining({ status: 'NO_DATA', model: 'gemini-test' }), summary, undefined);
        expect(JSON.parse(String(gemini.mock.calls[0]![1]?.body)).contents[0].parts[0].text).not.toContain('previous');
    });

    it('allows only the owner to continue or rerun and never calls Gemini on a missing conversation', async () => {
        vi.mocked(historyStore.loadContext).mockRejectedValue(new ApplicationError('HISTORY_NOT_FOUND', 'Conversation or message not found.', 404));
        expect((await post({ question, conversationId }, 'admin-owner')).status).toBe(404);
        expect((await post({}, 'admin-owner', '', rerunUrl())).status).toBe(404);
        expect(historyStore.loadContext).toHaveBeenCalledWith({ user: { id: 'admin-owner' }, userRole: 'admin' }, conversationId);
        expect(gemini).not.toHaveBeenCalled();
        expect(historyStore.appendTurn).not.toHaveBeenCalled();
    });

    it('bounds context and preserves the previous area on a year-only follow-up', async () => {
        const previous = { name: 'getWasteSummary', args: { scope: {
            metric: 'foodWaste', period, collectionArea: 'FSKTM',
        }, aggregation: { method: 'average', per: 'submission' } }, privateResult: 887766 } as const;
        vi.mocked(historyStore.loadContext).mockResolvedValue({ id: conversationId, turnCount: 1, context: previous });
        gemini.mockResolvedValueOnce(providerResponse(summary));
        database.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [['Faculty (FSKTM)']] });
        const response = await post({ question: 'What about 2024?', conversationId });
        expect(response.data).toMatchObject({ analyses: [{ args: {
            scope: { metric: 'foodWaste', period: { year: 2024 }, collectionArea: 'FSKTM' },
            aggregation: { method: 'average', per: 'submission' },
        } }] });
        const input = JSON.parse(String(gemini.mock.calls[0]![1]?.body)).contents[0].parts[0].text;
        expect(JSON.parse(input).previous).toEqual({ name: previous.name, args: previous.args });
        expect(input).not.toMatch(/887766|admin-owner|conversationId/);
        expect(database.mock.lastCall![1]).toContain('Faculty (FSKTM)');
    });

    it('keeps pending area parameters for clarification and leaves context intact on unsupported turns', async () => {
        gemini.mockResolvedValueOnce(providerResponse(areaSummary)).mockResolvedValueOnce(providerResponse(unsupported));
        database.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [['A (FSKTM)'], ['B (FSKTM)']] });
        expect((await post({ question: 'FSKTM in 2025' })).data.status).toBe('CLARIFICATION_REQUIRED');
        const context = vi.mocked(historyStore.appendTurn).mock.calls[0]![4];
        expect(context).toEqual(areaSummary);
        vi.mocked(historyStore.loadContext).mockResolvedValue({ id: conversationId, turnCount: 1, context });
        await post({ question: 'Forecast', conversationId });
        expect(vi.mocked(historyStore.appendTurn).mock.lastCall![4]).toEqual(areaSummary);
    });

    it('preserves validated context and waits for an explicit alternative after a median request', async () => {
        const previous = { name: 'getWasteSummary', args: { scope: { metric: 'foodWaste', period },
            aggregation: { method: 'sum' } } } as const;
        const average = { name: previous.name, args: { scope: previous.args.scope,
            aggregation: { method: 'average', per: 'submission' } } };
        vi.mocked(historyStore.loadContext).mockResolvedValue({ id: conversationId, turnCount: 1, context: previous });
        gemini.mockResolvedValueOnce(providerResponse(average)).mockResolvedValueOnce(providerResponse(average));
        const declined = await post({ question: 'What about the median per submission?', conversationId });
        expect(declined.data).toMatchObject({ status: 'UNSUPPORTED', call: unavailable });
        expect(gemini).toHaveBeenCalledOnce();
        expect(database).not.toHaveBeenCalled();
        const context = vi.mocked(historyStore.appendTurn).mock.lastCall![4];
        expect(context).toEqual(previous);
        vi.mocked(historyStore.loadContext).mockResolvedValue({ id: conversationId, turnCount: 2, context });
        database.mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [['2025-01-01', null, '2', '1000', '400', '600', false]] });
        const accepted = await post({ question: 'Use the average per submission instead of the median.', conversationId });
        expect(accepted.data).toMatchObject({ status: 'SUCCESS', analyses: [{ ...average, result: { result: { value: 5 } } }] });
        const input = JSON.parse(String(gemini.mock.lastCall![1]?.body)).contents[0].parts[0].text;
        expect(JSON.parse(input).previous).toEqual(previous);
    });

    it('serves authenticated history with bounded pagination and rejects foreign parameters', async () => {
        vi.mocked(historyStore.listConversations).mockResolvedValue({ conversations: [], nextOffset: null });
        const conversation = { id: conversationId, title: 'Private', turnCount: 1, createdAt: new Date(), updatedAt: new Date() };
        vi.mocked(historyStore.conversationHistory).mockResolvedValue({ conversation, messages: [], nextBeforeTurn: null });
        expect((await httpFetch(conversationsUrl())).status).toBe(401);
        expect((await httpFetch(messagesUrl(), { headers: { Authorization: 'Bearer ptj' } })).status).toBe(403);
        for (const suffix of ['?limit=51', '?limit=0', '?ownerId=someone', '?offset=-1']) {
            expect((await httpFetch(conversationsUrl() + suffix, { headers })).status).toBe(400);
        }
        const list = await httpFetch(conversationsUrl() + '?limit=5&offset=2', { headers });
        expect(await list.json()).toEqual({ success: true, conversations: [], nextOffset: null });
        expect(historyStore.listConversations).toHaveBeenCalledWith(expect.objectContaining({ user: { id: 'admin-owner' } }), 2, 5);
        const history = await httpFetch(messagesUrl() + '?beforeTurn=2', { headers });
        expect(history.status).toBe(200);
        expect(historyStore.conversationHistory).toHaveBeenCalledWith(expect.anything(), conversationId, 2, 20);
        expect(gemini).not.toHaveBeenCalled();
    });

    it('reruns only the saved analysis, ignores old values and makes no provider request', async () => {
        vi.mocked(historyStore.loadRerun).mockResolvedValue({ question, reply: saved });
        vi.mocked(historyStore.appendTurn).mockResolvedValue({ conversationId, messageId: 'new', turn: 2, rerunOf: messageId });
        database.mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [['2025-02-03', null, '1', '750', '750', '750', false]] });
        const response = await post({}, 'admin-owner', '', rerunUrl());
        expect(response.data).toMatchObject({ status: 'SUCCESS', model: 'original-model', rerunOf: messageId,
            analyses: [{ ...summary, result: { result: { value: 7.5 } } }] });
        expect(JSON.stringify(response.data)).not.toContain('private');
        expect(historyStore.appendTurn).toHaveBeenCalledWith(expect.anything(), expect.anything(), question,
            expect.objectContaining({ status: 'SUCCESS' }), summary, messageId);
        expect(gemini).not.toHaveBeenCalled();
    });

    it('rejects injected overrides, non-analytical messages and incompatible saved batches before running any tool', async () => {
        expect((await post({ args: summary.args }, 'admin-owner', '', rerunUrl())).status).toBe(400);
        expect(historyStore.loadRerun).not.toHaveBeenCalled();
        for (const reply of [
            { status: 'UNSUPPORTED' }, { status: 'CLARIFICATION_REQUIRED' }, { ...saved, analyses: [] },
            { ...saved, analyses: [summary, unsupported] },
            { ...saved, analyses: [summary, { name: 'arbitrary', args: {} }] },
            { ...saved, analyses: Array(4).fill(summary) },
            { ...saved, analyses: [{ name: 'getWasteComposition', args: { scope: { period }, categories: ['wetWaste', 'wasteToLandfill'] } }] },
        ]) {
            vi.mocked(historyStore.loadRerun).mockResolvedValueOnce({ question, reply });
            expect(await post({}, 'admin-owner', '', rerunUrl())).toMatchObject({ status: 422, data: { code: 'RERUN_UNAVAILABLE' } });
        }
        expect(database).not.toHaveBeenCalled();
        expect(gemini).not.toHaveBeenCalled();
        expect(historyStore.appendTurn).not.toHaveBeenCalled();
    });

    it('runs only the selected analysis with validated edited filters and preserves its original snapshot', async () => {
        const snapshot = { ...saved, analyses: [summary, { ...summary, args: {
            scope, aggregation: { method: 'average', per: 'submission' },
        } }] };
        const changed = { metric: 'foodWaste', collectionArea: 'FSKTM', dataResource: 'Manual Entry',
            period: { kind: 'range', startDate: '2024-03-01', endDate: '2024-04-30' } };
        vi.mocked(historyStore.loadRerun).mockResolvedValue({ question, reply: snapshot });
        database.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [['Faculty (FSKTM)']] })
            .mockResolvedValueOnce({ rows: [['2024-03-02', null, '2', '750', '350', '400', false]] });
        const response = await post({ edit: { index: 1, scope: changed } }, undefined, '', rerunUrl());
        expect(response.data).toMatchObject({ status: 'SUCCESS', edited: true, analyses: [{
            name: 'getWasteSummary', args: { scope: changed, aggregation: { method: 'average', per: 'submission' } },
            result: { result: { value: 3.75 } },
        }] });
        expect(database.mock.lastCall![1]).toEqual(['Approved', '2024-03-01', '2024-04-30', 'Faculty (FSKTM)', 'Manual Entry']);
        expect(snapshot.analyses[1]?.args.scope).toEqual(scope);
        expect(gemini).not.toHaveBeenCalled();
    });

    it('rejects invalid edits without letting the client select a tool, owner or arbitrary filters', async () => {
        const changed = { metric: 'foodWaste', period: { kind: 'range', startDate: '2024-03-01', endDate: '2024-04-30' } };
        vi.mocked(historyStore.loadRerun).mockResolvedValue({ question, reply: saved });
        for (const edit of [
            { index: 0, scope: changed, name: 'rankWaste' }, { index: 2, scope: changed }, { index: 0, scope: changed, baseline: changed },
            { index: 0, scope: { ...changed, ownerId: 'someone' } }, { index: 0, scope: { ...changed, metric: 'other' } },
            { index: 0, scope: { ...changed, period: { ...changed.period, endDate: '2024-01-01' } } },
        ]) expect((await post({ edit }, undefined, '', rerunUrl())).status).toBe(400);
        expect(database).not.toHaveBeenCalled();
        expect(historyStore.appendTurn).not.toHaveBeenCalled();
        expect(gemini).not.toHaveBeenCalled();
    });

    it('checks both sides of edited comparisons before querying data', async () => {
        const comparison = { name: 'compareWaste', args: {
            baseline: { ...scope, period: { kind: 'year', year: 2024 } }, comparison: scope, aggregation,
        } };
        vi.mocked(historyStore.loadRerun).mockResolvedValue({ question, reply: { ...saved, analyses: [comparison] } });
        const baseline = { metric: scope.metric, period: { kind: 'range', startDate: '2023-01-01', endDate: '2023-12-31' } };
        const changed = { metric: scope.metric, period: { kind: 'range', startDate: '2024-01-01', endDate: '2024-12-31' } };
        const edit = { index: 0, baseline, scope: changed };
        const invalid = { ...edit, scope: { ...changed, metric: 'foodWaste' } };
        expect((await post({ edit: invalid }, undefined, '', rerunUrl())).status).toBe(400);
        expect(database).not.toHaveBeenCalled();
        const result = await post({ edit }, undefined, '', rerunUrl());
        expect(result.data).toMatchObject({ edited: true, analyses: [{ name: 'compareWaste',
            args: { baseline, comparison: changed, aggregation } }] });
        expect(gemini).not.toHaveBeenCalled();
    });

    it('never returns unsaved answers on conflicting or failed writes', async () => {
        gemini.mockImplementation(async () => providerResponse(unsupported));
        vi.mocked(historyStore.appendTurn).mockRejectedValueOnce(new ApplicationError('HISTORY_CONFLICT', 'Conversation changed.', 409))
            .mockRejectedValueOnce(new Error('private database details'));
        expect((await post({ question, conversationId })).status).toBe(409);
        expect((await post()).status).toBe(500);
    });
});

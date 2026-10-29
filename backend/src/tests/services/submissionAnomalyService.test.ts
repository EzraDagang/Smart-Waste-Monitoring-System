import { beforeEach, describe, expect, it, vi } from 'vitest';
import service from '../../services/submissionAnomalyService.js';
import { supabaseClient } from '../../config/databaseConnection.js';
import { ApplicationError } from '../../utils/applicationError.js';
import { logService } from '../../utils/logger.js';

vi.mock('../../config/databaseConnection.js', () => ({ supabaseClient: { from: vi.fn() } }));
vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(), LogLevels: { DEBUG: 'DEBUG', INFO: 'INFO', WARN: 'WARN', ERROR: 'ERROR' },
}));

const anomaly = { id: 17, submission_id: 'submission-1', column_name: 'weight', status: 'ACTIVE', reason: 'unusual', created_at: '2026-01-01' } as const;
const failure = Object.assign(new Error('database failed'), { code: '23505' });

function chain(result: unknown = { data: anomaly, error: null }) {
    const query = {
        insert: vi.fn(), select: vi.fn(), single: vi.fn(), order: vi.fn(), eq: vi.fn(), update: vi.fn(), delete: vi.fn(),
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject),
    };
    for (const method of ['insert', 'select', 'order', 'eq', 'update', 'delete'] as const) query[method].mockReturnValue(query);
    query.single.mockResolvedValue(result);
    vi.mocked(supabaseClient.from).mockReturnValue(query as never);
    return query;
}

beforeEach(() => vi.resetAllMocks());

describe('SubmissionAnomalyService', () => {
    it('TC-01: Inserts one anomaly, selects the created row, and returns it', async () => {
        const q = chain();
        const input = { submission_id: 'submission-1', column_name: 'weight', reason: 'unusual', status: 'ACTIVE' as const };
        await expect(service.insert(input)).resolves.toBe(anomaly);
        expect(supabaseClient.from).toHaveBeenCalledExactlyOnceWith('submission_anomalies');
        expect(q.insert).toHaveBeenCalledExactlyOnceWith([input]);
        expect(q.select).toHaveBeenCalledOnce();
        expect(q.single).toHaveBeenCalledOnce();
    });

    it('TC-02: Converts an insert error into an ApplicationError', async () => {
        chain({ data: null, error: failure });
        await expect(service.insert({ reason: 'unusual' })).rejects.toBeInstanceOf(ApplicationError);
        expect(logService).toHaveBeenCalledWith('SubmissionAnomalyService', 'insert', 'ERROR', 'Error inserting anomaly', expect.any(ApplicationError));
    });

    it('TC-12: Insert query rejection propagates without conversion', async () => {
        const q = chain();
        q.single.mockRejectedValueOnce(failure);
        await expect(service.insert({ reason: 'unusual' })).rejects.toBe(failure);
    });

    it('TC-13: A success response without a row raises an intentional insert error', async () => {
        chain({ data: null, error: null });
        await expect(service.insert({ reason: 'unusual' })).rejects.toMatchObject({ errorType: 'INSERT_FAILED' });
    });

    it('TC-03: Returns ordered anomalies, including empty and null responses', async () => {
        for (const rows of [[anomaly], [], null]) {
            const q = chain({ data: rows, error: null });
            await expect(service.getAll()).resolves.toBe(rows);
            expect(q.select).toHaveBeenCalledWith('*');
            expect(q.order).toHaveBeenCalledWith('created_at', { ascending: false });
        }
    });

    it('TC-04: Filters anomalies by submission ID and orders newest first', async () => {
        const q = chain({ data: [anomaly], error: null });
        await expect(service.getBySubmissionId('submission-1')).resolves.toEqual([anomaly]);
        expect(q.eq).toHaveBeenCalledWith('submission_id', 'submission-1');
        expect(q.order).toHaveBeenCalledWith('created_at', { ascending: false });
    });

    it.each(['getAll', 'getBySubmissionId'] as const)('TC-05: %s propagates returned errors', async method => {
        chain({ data: null, error: failure });
        await expect(method === 'getAll' ? service.getAll() : service.getBySubmissionId('submission-1')).rejects.toBe(failure);
    });

    it.each(['getAll', 'getBySubmissionId'] as const)('TC-14: %s propagates rejected queries', async method => {
        const q = chain();
        q.then = (_resolve, reject) => Promise.reject(failure).then(_resolve, reject);
        await expect(method === 'getAll' ? service.getAll() : service.getBySubmissionId('submission-1')).rejects.toBe(failure);
    });

    it('TC-06: Updates a found anomaly with the supplied fields', async () => {
        const lookup = chain();
        const update = chain({ data: { ...anomaly, status: 'INACTIVE' }, error: null });
        vi.mocked(supabaseClient.from).mockReturnValueOnce(lookup as never).mockReturnValueOnce(update as never);
        await expect(service.update(anomaly.id, { status: 'INACTIVE' })).resolves.toMatchObject({ status: 'INACTIVE' });
        expect(lookup.eq).toHaveBeenCalledWith('id', anomaly.id);
        expect(update.update).toHaveBeenCalledWith({ status: 'INACTIVE' });
        expect(update.eq).toHaveBeenCalledWith('id', anomaly.id);
    });

    it.each(['error', 'missing'] as const)('TC-07: Update stops on %s lookup', async mode => {
        chain({ data: null, error: mode === 'error' ? failure : null });
        const promise = service.update(anomaly.id, { status: 'INACTIVE' });
        if (mode === 'error') await expect(promise).rejects.toBe(failure);
        else await expect(promise).rejects.toThrow('Anomaly not found');
        expect(supabaseClient.from).toHaveBeenCalledOnce();
    });

    it('TC-08: Propagates an update error after successful lookup', async () => {
        const lookup = chain();
        const update = chain({ data: null, error: failure });
        vi.mocked(supabaseClient.from).mockReturnValueOnce(lookup as never).mockReturnValueOnce(update as never);
        await expect(service.update(anomaly.id, { status: 'INACTIVE' })).rejects.toBe(failure);
    });

    it('TC-16: Update with no returned row and no error raises an intentional update error', async () => {
        const lookup = chain();
        const update = chain({ data: null, error: null });
        vi.mocked(supabaseClient.from).mockReturnValueOnce(lookup as never).mockReturnValueOnce(update as never);
        await expect(service.update(anomaly.id, {})).rejects.toMatchObject({ errorType: 'UPDATE_FAILED' });
    });

    it.each(['update', 'delete'] as const)('TC-15: %s propagates a rejected lookup', async method => {
        const q = chain();
        q.single.mockRejectedValueOnce(failure);
        await expect(method === 'update' ? service.update(anomaly.id, {}) : service.delete(anomaly.id)).rejects.toBe(failure);
        expect(supabaseClient.from).toHaveBeenCalledOnce();
    });

    it('TC-09: Deletes an existing anomaly and returns true', async () => {
        const lookup = chain();
        const deletion = chain({ error: null, count: 1 });
        vi.mocked(supabaseClient.from).mockReturnValueOnce(lookup as never).mockReturnValueOnce(deletion as never);
        await expect(service.delete(anomaly.id)).resolves.toBe(true);
        expect(deletion.delete).toHaveBeenCalledExactlyOnceWith({ count: 'exact' });
        expect(deletion.eq).toHaveBeenCalledWith('id', anomaly.id);
    });

    it.each(['error', 'missing'] as const)('TC-10: Delete stops on %s lookup', async mode => {
        chain({ data: null, error: mode === 'error' ? failure : null });
        const promise = service.delete(anomaly.id);
        if (mode === 'error') await expect(promise).rejects.toBe(failure);
        else await expect(promise).rejects.toThrow('Anomaly not found');
        expect(supabaseClient.from).toHaveBeenCalledOnce();
    });

    it('TC-11: Propagates a delete error after successful lookup', async () => {
        const lookup = chain();
        const deletion = chain({ error: failure });
        vi.mocked(supabaseClient.from).mockReturnValueOnce(lookup as never).mockReturnValueOnce(deletion as never);
        await expect(service.delete(anomaly.id)).rejects.toBe(failure);
    });

    it.each(['update', 'delete'] as const)('TC-17: %s propagates a rejection during its mutation', async method => {
        const lookup = chain();
        const mutation = chain();
        vi.mocked(supabaseClient.from).mockReturnValueOnce(lookup as never).mockReturnValueOnce(mutation as never);
        if (method === 'update') mutation.single.mockRejectedValueOnce(failure);
        else mutation.then = (_resolve, reject) => Promise.reject(failure).then(_resolve, reject);
        await expect(method === 'update' ? service.update(anomaly.id, {}) : service.delete(anomaly.id)).rejects.toBe(failure);
    });

    it('TC-18: A delete affecting zero rows should not report success', async () => {
        const lookup = chain();
        const deletion = chain({ data: [], count: 0, error: null });
        vi.mocked(supabaseClient.from).mockReturnValueOnce(lookup as never).mockReturnValueOnce(deletion as never);
        await expect(service.delete(anomaly.id)).rejects.toThrow(/not found|not deleted/i);
        expect(deletion.delete).toHaveBeenCalledWith({ count: 'exact' });
    });

    it('TC-19: Insert with no returned row should report an intentional insertion error', async () => {
        chain({ data: null, error: null });
        await expect(service.insert({ reason: 'unusual' })).rejects.toMatchObject({
            message: expect.stringMatching(/insert|no data|no row/i),
        });
    });

    it('TC-20: Update with no returned row should report a missing or failed update', async () => {
        const lookup = chain();
        const update = chain({ data: null, error: null });
        vi.mocked(supabaseClient.from).mockReturnValueOnce(lookup as never).mockReturnValueOnce(update as never);
        await expect(service.update(anomaly.id, {})).rejects.toThrow(/not found|update|no row/i);
    });
});

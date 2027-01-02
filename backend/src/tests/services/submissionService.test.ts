import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import service from '../../services/submissionService.js';
import AuditService from '../../services/auditService.js';
import AIService from '../../services/AIService.js';
import anomalyService from '../../services/submissionAnomalyService.js';
import { db, supabaseClient } from '../../config/databaseConnection.js';
import { logService } from '../../utils/logger.js';
import * as filtering from '../../utils/filter.js';
import type { WasteSubmission } from '../../types/wasteSubmission.js';

vi.mock('../../config/databaseConnection.js', () => ({ db: { transaction: vi.fn() }, supabaseClient: { from: vi.fn() } }));
vi.mock('../../services/auditService.js', () => ({ default: { logAction: vi.fn() } }));
vi.mock('../../services/AIService.js', () => ({ default: { analyzeData: vi.fn() } }));
vi.mock('../../services/submissionAnomalyService.js', () => ({ default: { insertMany: vi.fn() } }));
vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(), LogLevels: { DEBUG: 'DEBUG', WARN: 'WARN', ERROR: 'ERROR', INFO: 'INFO' },
}));

const ID = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const actor = 'admin@example.com';
const failure = new Error('database unavailable');
const now = new Date('2026-10-27T04:00:00.000Z');
const row: WasteSubmission = {
    id: ID, date: '2025-01-15', updated_at: now, wet_waste_mix: 7,
    dry_waste_landscape: 3, food_waste_compost_open_air: 10,
    food_waste_anaerobic_digestion: 5, green_waste_compost_open_air: 8,
    textile_waste_recycled_reused: 2, waste_separated_collected: 15,
    used_cooking_oil: 0, aerobic_composting: 0, anaerobic_composting: 0,
    waste_composted: 12, waste_to_landfill: 4, main_disposal_method: 'Landfill',
    main_collection_area: 'Campus', data_resource: 'Manual Entry', status: 'Pending',
    reviewed_by: null, submitted_by: actor,
};
const row2 = { ...row, id: ID2 };
const tx = { execute: vi.fn() };
const audit = vi.mocked(AuditService.logAction);
const ai = vi.mocked(AIService.analyzeData);
const anomalyInsert = vi.mocked(anomalyService.insertMany);
const transaction = vi.mocked(db.transaction);
const dialect = new PgDialect();
let events: string[];

function expectAnomalyFailureLogged() {
    expect(logService).toHaveBeenCalledWith('SubmissionServices', 'submitData', 'ERROR', 'Anomaly detection failed; submission was saved', failure);
}

function statement() {
    const compiled = dialect.sqlToQuery(tx.execute.mock.calls[0]![0] as SQL);
    return { text: compiled.sql.replace(/\s+/g, ' ').trim(), params: compiled.params };
}

type Result = { data: any; error?: Error | null; count?: number | null };
function readQuery(result: Result, rejection?: Error) {
    let range: [number, number] | undefined;
    const q = {
        select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(),
        gt: vi.fn(), lt: vi.fn(), gte: vi.fn(), lte: vi.fn(), ilike: vi.fn(),
        single: vi.fn(),
        then(resolve: (value: Result) => unknown, reject: (reason: Error) => unknown) {
            const response = range && Array.isArray(result.data)
                ? { ...result, data: result.data.slice(range[0], range[1] + 1) }
                : result;
            return (rejection ? Promise.reject(rejection) : Promise.resolve(response)).then(resolve, reject);
        },
    };
    for (const method of ['select', 'eq', 'order', 'range', 'gt', 'lt', 'gte', 'lte', 'ilike'] as const) {
        q[method].mockReturnValue(q);
    }
    q.range.mockImplementation((from: number, to: number) => { range = [from, to]; return q; });
    q.single.mockImplementation(() => rejection ? Promise.reject(rejection) : Promise.resolve(result));
    vi.mocked(supabaseClient.from).mockReturnValue(q as never);
    return q;
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    events = [];
    transaction.mockImplementation(async callback => {
        events.push('begin');
        try {
            const value = await callback(tx as never);
            events.push('commit');
            return value;
        } catch (error) {
            events.push('rollback');
            throw error;
        }
    });
    tx.execute.mockImplementation(async () => { events.push('mutation'); return [row]; });
    audit.mockImplementation(async () => { events.push('audit'); return {} as never; });
    ai.mockImplementation(async () => { events.push('AI'); return []; });
    anomalyInsert.mockImplementation(async anomalies => { if (anomalies.length) events.push('anomaly'); });
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('SubmissionService.submitData', () => {
    it('normalizes blank disposal methods to null in submitted rows without changing the input', async () => {
        const input = { ...row, main_disposal_method: '   ' };
        await service.submitData(input);
        const params = statement().params;
        expect(params[Object.keys(input).indexOf('main_disposal_method')]).toBeNull();
        expect(input.main_disposal_method).toBe('   ');
    });

    it('TC-01/03: Defaults date and actor, overrides protected fields, and leaves input unchanged', async () => {
        const input = { ...row, date: '', status: 'Rejected' as const, reviewed_by: actor };
        const original = { ...input };
        await expect(service.submitData(input)).resolves.toEqual({ success: true, ids: [ID] });
        const sql = statement();
        expect(sql.params).toContain('2026-10-27');
        expect(sql.params).toContain('Pending');
        expect(sql.params).toContain(null);
        expect(sql.params).toContain('System');
        expect(sql.params).not.toContain('Rejected');
        expect(input).toEqual(original);
        expect(audit).toHaveBeenCalledWith({ performed_by: 'System', action_type: 'INSERT', record_id: [ID] }, tx);
    });

    it('TC-02/04/05: Inserts a parameterized batch, audits returned IDs in the same transaction, then analyzes', async () => {
        const input = [{ ...row, main_collection_area: "O'Hare" }, { ...row2, main_collection_area: 'Campus' }];
        tx.execute.mockImplementationOnce(async () => { events.push('mutation'); return [row, row2]; });
        expect(await service.submitData(input, actor)).toEqual({ success: true, ids: [ID, ID2] });
        const sql = statement();
        expect(sql.text).toMatch(/^INSERT INTO waste_submissions .* VALUES .* RETURNING \*$/);
        expect(sql.text).not.toContain("O'Hare");
        expect(sql.params).toEqual(input.flatMap(item => Object.values(item)));
        expect(audit).toHaveBeenCalledExactlyOnceWith({ performed_by: actor, action_type: 'INSERT', record_id: [ID, ID2] }, tx);
        expect(ai).toHaveBeenCalledExactlyOnceWith([row, row2]);
        expect(events).toEqual(['begin', 'mutation', 'audit', 'commit', 'AI']);
    });

    it('TC-03: Preserves an explicit date and custom actor', async () => {
        await service.submitData(row, actor);
        expect(statement().params).toContain(row.date);
        expect(statement().params).toContain(actor);
        expect(audit).toHaveBeenCalledWith(expect.objectContaining({ performed_by: actor }), tx);
    });

    it.each([[], null])('TC-06: Rejects empty INSERT results (%s) before audit or AI', async result => {
        tx.execute.mockResolvedValueOnce(result);
        await expect(service.submitData(row)).rejects.toThrow('Unexpected error occurred when inserting data');
        expect(events).toEqual(['begin', 'rollback']);
        expect(audit).not.toHaveBeenCalled();
        expect(ai).not.toHaveBeenCalled();
    });

    it('TC-06: Propagates INSERT failure without audit or AI', async () => {
        tx.execute.mockRejectedValueOnce(failure);
        await expect(service.submitData(row)).rejects.toBe(failure);
        expect(events).toEqual(['begin', 'rollback']);
        expect(audit).not.toHaveBeenCalled();
        expect(ai).not.toHaveBeenCalled();
    });

    it('TC-07: Propagates audit failure inside the transaction without AI', async () => {
        audit.mockRejectedValueOnce(failure);
        await expect(service.submitData(row)).rejects.toBe(failure);
        expect(events).toEqual(['begin', 'mutation', 'rollback']);
        expect(ai).not.toHaveBeenCalled();
    });

    it('TC-07: Propagates transaction completion failure without AI', async () => {
        transaction.mockImplementationOnce(async callback => { await callback(tx as never); throw failure; });
        await expect(service.submitData(row)).rejects.toBe(failure);
        expect(ai).not.toHaveBeenCalled();
    });

    it('TC-08/09: Matches out-of-order AI results by ID and persists all matching anomalies in one call', async () => {
        tx.execute.mockResolvedValueOnce([row, row2]);
        ai.mockResolvedValueOnce([
            { id: ID2, is_anomaly: true, anomalies: [{ column: 'wet_waste_mix', reason: 'Too high' }, { column: 'date', reason: 'Unusual' }] },
            { id: ID, is_anomaly: true, anomalies: [{ column: 'used_cooking_oil', reason: 'High' }] },
            { id: 'unmatched', is_anomaly: true, anomalies: [{ column: 'date', reason: 'Ignored' }] },
        ] as never);
        expect(await service.submitData([row, row2])).toEqual({ success: true, ids: [ID, ID2] });
        expect(anomalyInsert).toHaveBeenCalledExactlyOnceWith([
            { submission_id: ID, column_name: 'used_cooking_oil', reason: 'High', status: 'ACTIVE' },
            { submission_id: ID2, column_name: 'wet_waste_mix', reason: 'Too high', status: 'ACTIVE' },
            { submission_id: ID2, column_name: 'date', reason: 'Unusual', status: 'ACTIVE' },
        ]);
        expect(events).toEqual(['begin', 'audit', 'commit', 'anomaly']);
        expect(ai.mock.invocationCallOrder[0]).toBeLessThan(anomalyInsert.mock.invocationCallOrder[0]!);
    });

    it('TC-08: Skips AI results that do not match any inserted record', async () => {
        ai.mockResolvedValueOnce([{ id: ID2, is_anomaly: true, anomalies: [] }] as never);
        await expect(service.submitData(row)).resolves.toEqual({ success: true, ids: [ID] });
        expect(anomalyInsert).toHaveBeenCalledExactlyOnceWith([]);
    });

    it('TC-10: AI failure after commit is logged and the submission succeeds', async () => {
        ai.mockRejectedValueOnce(failure);
        await expect(service.submitData(row)).resolves.toEqual({ success: true, ids: [ID] });
        expect(events).toEqual(['begin', 'mutation', 'audit', 'commit']);
        expect(ai).toHaveBeenCalledOnce();
        expectAnomalyFailureLogged();
        expect(anomalyInsert).not.toHaveBeenCalled();
    });

    it('TC-11: A failed anomaly write after commit is logged and the submission succeeds', async () => {
        ai.mockResolvedValueOnce([{ id: ID, is_anomaly: true, anomalies: [
            { column: 'date', reason: 'a' }, { column: 'wet_waste_mix', reason: 'b' }, { column: 'status', reason: 'c' },
        ] }] as never);
        anomalyInsert.mockRejectedValueOnce(failure);
        await expect(service.submitData(row)).resolves.toEqual({ success: true, ids: [ID] });
        expect(anomalyInsert).toHaveBeenCalledOnce();
        expect(events).toContain('commit');
        expectAnomalyFailureLogged();
    });

    it('Saves an empty column name when an anomaly has no specific column', async () => {
        ai.mockResolvedValueOnce([{ id: ID, is_anomaly: true, anomalies: [{ column: null, reason: 'Unusual mix' }] }] as never);
        await service.submitData(row);
        expect(anomalyInsert).toHaveBeenCalledExactlyOnceWith([{ submission_id: ID, column_name: '', reason: 'Unusual mix', status: 'ACTIVE' }]);
    });
});

describe('SubmissionService.updateStatus', () => {
    it('TC-12/13/15/16: Fetches target, updates by ID, audits old/new status, and returns row', async () => {
        const q = readQuery({ data: { status: 'Pending', batch_id: null } });
        expect(await service.updateStatus(ID, 'Approved')).toBe(row);
        expect(q.select).toHaveBeenCalledWith('status, batch_id');
        expect(q.eq).toHaveBeenCalledWith('id', ID);
        expect(q.single).toHaveBeenCalledOnce();
        const sql = statement();
        expect(sql.text).toMatch(/^UPDATE waste_submissions SET status = \$1, reviewed_by = \$2 WHERE id = \$3 RETURNING \*$/);
        expect(sql.params).toEqual(['Approved', 'System', ID]);
        expect(audit).toHaveBeenCalledExactlyOnceWith({
            performed_by: 'System', action_type: 'UPDATE', record_id: ID,
            old_data: { Status: 'Pending' }, new_data: { Status: 'Approved', 'Reviewed By': 'System' },
        }, tx);
        expect(events).toEqual(['begin', 'mutation', 'audit', 'commit']);
    });

    it('TC-14/15: Updates a whole batch with a custom reviewer but returns only the first row', async () => {
        readQuery({ data: { status: 'Pending', batch_id: 'batch-1' } });
        tx.execute.mockResolvedValueOnce([row, row2]);
        expect(await service.updateStatus(ID, 'Rejected', actor)).toBe(row);
        expect(statement().text).toContain('WHERE batch_id = $3');
        expect(statement().params).toEqual(['Rejected', actor, 'batch-1']);
        expect(audit).toHaveBeenCalledWith(expect.objectContaining({ record_id: 'batch-1', new_data: { Status: 'Rejected', 'Reviewed By': actor } }), tx);
    });

    it.each(['envelope', 'rejection'])('TC-17: Propagates fetch %s without transaction', async mode => {
        readQuery({ data: null, error: mode === 'envelope' ? failure : null }, mode === 'rejection' ? failure : undefined);
        await expect(service.updateStatus(ID, 'Approved')).rejects.toBe(failure);
        expect(transaction).not.toHaveBeenCalled();
        expect(audit).not.toHaveBeenCalled();
    });

    it.each([[], null])('TC-18: Empty UPDATE result (%s) rejects before audit', async result => {
        readQuery({ data: { status: 'Pending', batch_id: null } });
        tx.execute.mockResolvedValueOnce(result);
        await expect(service.updateStatus(ID, 'Approved')).rejects.toThrow(`Error updating status for id: ${ID}`);
        expect(audit).not.toHaveBeenCalled();
    });

    it('TC-18: UPDATE rejection propagates without audit', async () => {
        readQuery({ data: { status: 'Pending', batch_id: null } });
        tx.execute.mockRejectedValueOnce(failure);
        await expect(service.updateStatus(ID, 'Approved')).rejects.toBe(failure);
        expect(audit).not.toHaveBeenCalled();
    });

    it('TC-19: Audit rejection aborts transaction callback', async () => {
        readQuery({ data: { status: 'Pending', batch_id: null } });
        audit.mockRejectedValueOnce(failure);
        await expect(service.updateStatus(ID, 'Approved')).rejects.toBe(failure);
        expect(events).toEqual(['begin', 'mutation', 'rollback']);
    });

    it('TC-19: Transaction completion rejection propagates', async () => {
        readQuery({ data: { status: 'Pending', batch_id: null } });
        transaction.mockImplementationOnce(async callback => { await callback(tx as never); throw failure; });
        await expect(service.updateStatus(ID, 'Approved')).rejects.toBe(failure);
    });
});

describe('SubmissionService reads', () => {
    it('TC-20: getBatchSubmissions returns raw batch data, including empty/null', async () => {
        for (const data of [[row, row2], [], null]) {
            const q = readQuery({ data });
            expect(await service.getBatchSubmissions('batch-1')).toBe(data);
            expect(q.select).toHaveBeenCalledWith('*');
            expect(q.eq).toHaveBeenCalledWith('batch_id', 'batch-1');
        }
    });

    it.each(['envelope', 'rejection'])('TC-20: getBatchSubmissions propagates %s error', async mode => {
        readQuery({ data: null, error: mode === 'envelope' ? failure : null }, mode === 'rejection' ? failure : undefined);
        await expect(service.getBatchSubmissions('batch-1')).rejects.toBe(failure);
    });

    it('TC-21/22: Orders exact-count query and applies filtering before chunked reads', async () => {
        const base = readQuery({ data: [] });
        const filtered = readQuery({ data: [row], count: 1 });
        vi.mocked(supabaseClient.from).mockReturnValue(base as never);
        const filterSpy = vi.spyOn(filtering, 'applyFilters').mockReturnValue(filtered);
        const filters = [{ field: 'status', value: 'Pending' }];
        expect(await service.getAllSubmissions(filters, actor)).toEqual({ data: [{ ...row, is_batch: false }], total: 1 });
        expect(base.select).toHaveBeenCalledWith('*', { count: 'exact' });
        expect(base.order).toHaveBeenCalledWith('date', { ascending: false });
        expect(base.eq).toHaveBeenCalledWith('submitted_by', actor);
        expect(filterSpy).toHaveBeenCalledExactlyOnceWith(base, filters, { exactFields: ['data_resource', 'status'] });
        expect(filtered.range).toHaveBeenCalledExactlyOnceWith(0, 999);
        expect(filterSpy.mock.invocationCallOrder[0]).toBeLessThan(filtered.range.mock.invocationCallOrder[0]!);
    });

    it('TC-22: Omitted optional arguments skip actor filter and return all groups', async () => {
        const q = readQuery({ data: [] });
        const filterSpy = vi.spyOn(filtering, 'applyFilters');
        await service.getAllSubmissions();
        expect(q.eq).not.toHaveBeenCalled();
        expect(filterSpy).toHaveBeenCalledWith(q, undefined, { exactFields: ['data_resource', 'status'] });
        expect(q.range).toHaveBeenCalledWith(0, 999);
    });

    it('TC-23: Groups interleaved batches once, retains first row and standalone ordering', async () => {
        const records = [
            { ...row, batch_id: 'a' }, { ...row2, id: 'single', batch_id: null },
            { ...row2, batch_id: 'b' }, { ...row2, batch_id: 'a' },
            { ...row, id: 'last', batch_id: '' }, { ...row, batch_id: 'b' },
        ];
        readQuery({ data: records, count: 99 });
        expect(await service.getAllSubmissions()).toEqual({ data: [
            { ...records[0], is_batch: true, record_count: 2 },
            { ...records[1], is_batch: false },
            { ...records[2], is_batch: true, record_count: 2 },
            { ...records[4], is_batch: false },
        ], total: 4 });
    });

    it.each([null, []])('TC-24: getAllSubmissions normalizes %s data to empty results', async data => {
        readQuery({ data, count: null });
        expect(await service.getAllSubmissions()).toEqual({ data: [], total: 0 });
    });

    it.each(['envelope', 'rejection'])('TC-24: getAllSubmissions propagates %s error', async mode => {
        readQuery({ data: null, error: mode === 'envelope' ? failure : null }, mode === 'rejection' ? failure : undefined);
        await expect(service.getAllSubmissions()).rejects.toBe(failure);
    });

    it('TC-25/26: Pending query groups first batch row, counts duplicates, and handles empty results', async () => {
        const records = [{ ...row, batch_id: 'a' }, row2, { ...row2, batch_id: 'a' }];
        const q = readQuery({ data: records });
        expect(await service.getPendingSubmissions()).toEqual([
            { ...records[0], is_batch: true, record_count: 2 }, { ...row2, is_batch: false },
        ]);
        expect(q.eq).toHaveBeenCalledWith('status', 'Pending');
        expect(q.order).toHaveBeenCalledWith('created_at', { ascending: false });
        readQuery({ data: [] });
        expect(await service.getPendingSubmissions()).toEqual([]);
    });

    it.each(['envelope', 'rejection'])('TC-26: Pending query propagates %s error', async mode => {
        readQuery({ data: null, error: mode === 'envelope' ? failure : null }, mode === 'rejection' ? failure : undefined);
        await expect(service.getPendingSubmissions()).rejects.toBe(failure);
    });

    it('TC-27: getSubmissions selects a single ID and returns the record or null', async () => {
        const q = readQuery({ data: row });
        expect(await service.getSubmissions(ID)).toBe(row);
        expect(q.select).toHaveBeenCalledWith('*');
        expect(q.eq).toHaveBeenCalledWith('id', ID);
        expect(q.single).toHaveBeenCalledOnce();
        readQuery({ data: null });
        expect(await service.getSubmissions(ID)).toBeNull();
    });

    it.each(['envelope', 'rejection'])('TC-27: getSubmissions propagates %s error', async mode => {
        readQuery({ data: null, error: mode === 'envelope' ? failure : null }, mode === 'rejection' ? failure : undefined);
        await expect(service.getSubmissions(ID)).rejects.toBe(failure);
    });
});

describe('Regression cases', () => {
    it('TC-28: Reject empty insertion before starting a transaction', async () => {
        await expect(service.submitData([])).rejects.toThrow(/validation|empty/i);
        expect(transaction).not.toHaveBeenCalled();
    });

    it('TC-29: Preserves fields from later batch rows and defaults absent values', async () => {
        const input = [row, { ...row2, later_only_field: 42 }];
        await service.submitData(input);
        const { text, params } = statement();
        expect(text).toContain('"later_only_field"');
        expect(text).toContain('DEFAULT');
        expect(params).toContain(42);
        expect(params.filter(value => value === 42)).toHaveLength(1);
    });

    it('TC-30: Escape embedded quotes in dynamic SQL column identifiers', async () => {
        const input = { ...row, 'unsafe"name': 1 };
        await service.submitData(input);
        expect(statement().text).toContain('"unsafe""name"');
    });

    it('TC-31: Reject a missing status target before the update transaction', async () => {
        readQuery({ data: null });
        await expect(service.updateStatus(ID, 'Approved')).rejects.toMatchObject({
            errorType: 'NOT_FOUND', statusCode: 404, message: expect.stringMatching(/not found/i),
        });
        expect(transaction).not.toHaveBeenCalled();
        expect(audit).not.toHaveBeenCalled();
    });

    it('TC-32: Batch audit records the batch ID rather than a single submission ID', async () => {
        readQuery({ data: { status: 'Pending', batch_id: 'batch-1' } });
        tx.execute.mockResolvedValueOnce([row, row2]);
        await service.updateStatus(ID, 'Approved');
        expect(audit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ record_id: 'batch-1' }), tx);
    });

    it('TC-33: Returns every group with accurate batch counts across bounded reads', async () => {
        const batch = Array.from({ length: 1001 }, (_, i) => ({ ...row, id: `batch-row-${i}`, batch_id: 'batch-1' }));
        const single = { ...row2, batch_id: null };
        const q = readQuery({ data: [...batch, single], count: 1002 });
        expect(await service.getAllSubmissions()).toEqual({
            data: [
                { ...batch[0], is_batch: true, record_count: 1001 },
                { ...single, is_batch: false },
            ],
            total: 2,
        });
        expect(q.range.mock.calls).toEqual([[0, 999], [1000, 1999]]);
    });

    it('TC-34: Treat null pending data without an error as empty results', async () => {
        readQuery({ data: null });
        await expect(service.getPendingSubmissions()).resolves.toEqual([]);
    });
});

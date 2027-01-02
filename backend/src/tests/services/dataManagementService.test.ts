import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import service from '../../services/dataManagementService.js';
import AuditService from '../../services/auditService.js';
import AIService from '../../services/AIService.js';
import { logService } from '../../utils/logger.js';
import anomalyService from '../../services/submissionAnomalyService.js';
import { db, supabaseClient } from '../../config/databaseConnection.js';
import { collectionPoint, wasteColumns } from '../../db/schema.js';
import { ApplicationError } from '../../utils/applicationError.js';
import * as filtering from '../../utils/filter.js';
import * as pagination from '../../utils/pagination.js';
import type { WasteSubmission } from '../../types/wasteSubmission.js';

// Reads still use Supabase. Mutations must use the callback's Drizzle transaction.
vi.mock('../../config/databaseConnection.js', () => ({
    supabaseClient: { from: vi.fn() },
    db: { execute: vi.fn(), transaction: vi.fn(), select: vi.fn() },
}));
vi.mock('../../services/auditService.js', () => ({ default: { logAction: vi.fn() } }));
vi.mock('../../services/AIService.js', () => ({ default: { analyzeData: vi.fn() } }));
vi.mock('../../services/submissionAnomalyService.js', () => ({ default: { insert: vi.fn() } }));
vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(),
    LogLevels: { DEBUG: 'DEBUG', INFO: 'INFO', WARN: 'WARN', ERROR: 'ERROR' },
}));

const ID = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const DELETE_ID = '33333333-3333-4333-8333-333333333333';
const ACTOR = 'admin@example.com';
const NOW = new Date('2026-10-27T04:00:00.000Z');
const row: WasteSubmission = {
    id: ID, date: '2025-01-15', updated_at: NOW,
    wet_waste_mix: 7, dry_waste_landscape: 3,
    food_waste_compost_open_air: 10, food_waste_anaerobic_digestion: 5,
    green_waste_compost_open_air: 8, textile_waste_recycled_reused: 2,
    waste_separated_collected: 15, used_cooking_oil: 0,
    aerobic_composting: 0, anaerobic_composting: 0,
    waste_composted: 12, waste_to_landfill: 4,
    main_disposal_method: 'Landfill', main_collection_area: 'Campus',
    data_resource: 'Manual Entry', status: 'Approved', reviewed_by: null, submitted_by: ACTOR,
};
const otherRow = { ...row, id: ID2 };
const failure = new Error('database unavailable');
const dbMock = vi.mocked(db);
const audit = vi.mocked(AuditService.logAction);
const ai = vi.mocked(AIService.analyzeData);
const anomalyInsert = vi.mocked(anomalyService.insert);
const dialect = new PgDialect();

// This harness verifies orchestration and rejection, not actual PostgreSQL rollback.
const tx = { execute: vi.fn(), update: vi.fn() };
const updateChain = { set: vi.fn(), where: vi.fn(), returning: vi.fn() };
const selectChain = { from: vi.fn(), where: vi.fn(), limit: vi.fn() };
let events: string[];

type ReadResult = { data: unknown; error?: unknown; count?: number | null };
function readQuery(result: ReadResult, rejection?: Error) {
    const chain = {
        select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(), returns: vi.fn(),
        gt: vi.fn(), lt: vi.fn(), gte: vi.fn(), lte: vi.fn(), ilike: vi.fn(),
        // Error envelopes resolve; transport failures reject. Both paths matter.
        then(resolve: (value: ReadResult) => unknown, reject: (reason: Error) => unknown) {
            return (rejection ? Promise.reject(rejection) : Promise.resolve(result)).then(resolve, reject);
        },
    };
    for (const method of ['select', 'eq', 'order', 'range', 'returns', 'gt', 'lt', 'gte', 'lte', 'ilike'] as const) {
        chain[method].mockReturnValue(chain);
    }
    vi.mocked(supabaseClient.from).mockReturnValue(chain as never);
    return chain;
}

function compile(statement: SQL) {
    const result = dialect.sqlToQuery(statement);
    return { text: result.sql.replace(/\s+/g, ' ').trim(), params: result.params };
}
function mutation(index = 0) {
    return compile(tx.execute.mock.calls[index]![0] as SQL);
}
function rootQuery(index = 0) {
    return compile(dbMock.execute.mock.calls[index]![0] as SQL);
}
function prepareUpdate(labels: unknown[] = [{ columnName: 'wet_waste_mix', label: 'Wet Waste' }]) {
    dbMock.execute.mockResolvedValueOnce([row] as never);
    selectChain.where.mockResolvedValueOnce(labels);
    tx.execute.mockImplementation(async () => {
        events.push('mutation');
        return [{ ...row, wet_waste_mix: 20, updated_at: NOW.toISOString() }];
    });
}
function prepareDelete(batch: boolean) {
    tx.execute.mockImplementationOnce(async () => {
        events.push('mutation');
        return batch ? [row, otherRow] : [row];
    });
}
function expectAudit(action: string, actor = 'System') {
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ action_type: action, performed_by: actor }), tx,
    );
    expect(dbMock.transaction).toHaveBeenCalledTimes(1);
}
function expectNoTransaction() {
    expect(dbMock.transaction).not.toHaveBeenCalled();
    expect(tx.execute).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    events = [];
    dbMock.transaction.mockImplementation(async callback => {
        events.push('begin');
        try {
            const result = await callback(tx as never);
            events.push('transaction resolved');
            return result;
        } catch (error) {
            events.push('transaction rejected');
            throw error;
        }
    });
    tx.execute.mockImplementation(async () => {
        events.push('mutation');
        return [structuredClone(row)];
    });
    tx.update.mockReturnValue(updateChain);
    updateChain.set.mockReturnValue(updateChain);
    updateChain.where.mockReturnValue(updateChain);
    updateChain.returning.mockImplementation(async () => {
        events.push('mutation');
        return [{ label: 'Wet Waste' }];
    });
    dbMock.select.mockReturnValue(selectChain as never);
    selectChain.from.mockReturnValue(selectChain);
    selectChain.where.mockReturnValue(selectChain);
    selectChain.limit.mockResolvedValue([]);
    audit.mockImplementation(async () => {
        events.push('audit');
        return { id: DELETE_ID } as never;
    });
    ai.mockImplementation(async () => { events.push('AI'); return []; });
    anomalyInsert.mockResolvedValue({} as never);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('DataManagementService', () => {
    describe('getAllData', () => {
        it('TC-01: Fetches approved records ordered by date with exact total', async () => {
            const q = readQuery({ data: [row], count: 42 });
            expect(await service.getAllData()).toEqual({ data: [row], total: 42 });
            expect(supabaseClient.from).toHaveBeenCalledWith('waste_submissions');
            expect(q.select).toHaveBeenCalledWith('*', { count: 'exact' });
            expect(q.eq).toHaveBeenCalledWith('status', 'Approved');
            expect(q.order).toHaveBeenCalledWith('date', { ascending: false });
            expect(q.range).not.toHaveBeenCalled();
            expectNoTransaction();
        });

        // Detailed ranges/operators are tested in the utility suites, not duplicated here.
        it.each([[undefined, undefined], [2, 5], [2, undefined]] as const)(
            'TC-02: Delegates optional pagination arguments (%s, %s)', async (page, size) => {
                const q = readQuery({ data: [] });
                const spy = vi.spyOn(pagination, 'applyPagination');
                await service.getAllData(page, size);
                expect(spy).toHaveBeenCalledExactlyOnceWith(q, page, size);
            },
        );

        it('TC-11: Filters before pagination and consumes both returned query builders', async () => {
            const base = readQuery({ data: [] });
            const filtered = readQuery({ data: [] });
            const paginated = readQuery({ data: [row], count: 10 });
            vi.mocked(supabaseClient.from).mockReturnValue(base as never);
            const filterSpy = vi.spyOn(filtering, 'applyFilters').mockReturnValue(filtered);
            const pageSpy = vi.spyOn(pagination, 'applyPagination').mockReturnValue(paginated);
            const filters = [{ field: 'id', value: ID }];
            expect(await service.getAllData(2, 5, filters)).toEqual({ data: [row], total: 10 });
            expect(filterSpy).toHaveBeenCalledExactlyOnceWith(base, filters, {
                exactFields: ['id', 'collection_point_id', 'data_resource'],
            });
            expect(pageSpy).toHaveBeenCalledExactlyOnceWith(filtered, 2, 5);
            expect(filterSpy.mock.invocationCallOrder[0]).toBeLessThan(pageSpy.mock.invocationCallOrder[0]!);
        });

        it('TC-11: Delegates omitted filters to the shared helper', async () => {
            const q = readQuery({ data: [] });
            const spy = vi.spyOn(filtering, 'applyFilters');
            await service.getAllData();
            expect(spy).toHaveBeenCalledExactlyOnceWith(q, undefined, {
                exactFields: ['id', 'collection_point_id', 'data_resource'],
            });
        });

        it.each([0, null, undefined])('TC-13: Empty results with count %s return total zero', async count => {
            readQuery({ data: [], ...(count === undefined ? {} : { count }) });
            expect(await service.getAllData()).toEqual({ data: [], total: 0 });
        });

        it.each(['envelope', 'rejection'])('TC-12: Propagates Supabase %s errors', async mode => {
            readQuery({ data: null, error: mode === 'envelope' ? failure : null },
                mode === 'rejection' ? failure : undefined);
            await expect(service.getAllData()).rejects.toBe(failure);
        });
    });

    describe('addData', () => {
        it('normalizes an empty disposal method to null without changing other fields', async () => {
            const input = { ...row, main_disposal_method: '', wet_waste_mix: 0 };
            await service.addData(input);
            const params = mutation().params;
            expect(params[Object.keys(input).indexOf('main_disposal_method')]).toBeNull();
            expect(params[Object.keys(input).indexOf('wet_waste_mix')]).toBe(0);
            expect(input.main_disposal_method).toBe('');
        });

        it.each([false, true])('TC-14/15/19: Inserts and audits using one transaction (batch=%s)', async batch => {
            const records = batch ? [row, otherRow] : [row];
            tx.execute.mockImplementation(async () => { events.push('mutation'); return records; });
            expect(await service.addData(batch ? records : row, ACTOR)).toEqual(records);
            const sql = mutation();
            expect(sql.text).toMatch(/^INSERT INTO waste_submissions .* VALUES .* RETURNING \*$/);
            expect(sql.params).toEqual(records.flatMap(record => Object.values(record)));
            expect(audit).toHaveBeenCalledWith({
                action_type: 'INSERT', performed_by: ACTOR, record_id: records.map(record => record.id),
            }, tx);
            expectAudit('INSERT', ACTOR);
            expect(dbMock.execute).not.toHaveBeenCalled();
            expect(ai).toHaveBeenCalledExactlyOnceWith(records);
            expect(events).toEqual(['begin', 'mutation', 'audit', 'transaction resolved', 'AI']);
        });

        it('TC-16/17: Defaults actor and missing status without mutating input', async () => {
            const { status: _status, ...input } = row;
            const original = structuredClone(input);
            await service.addData(input as WasteSubmission);
            const columns = [...Object.keys(input), 'status'];
            expect(mutation().params[columns.indexOf('status')]).toBe('Approved');
            expect(mutation().params[columns.indexOf('submitted_by')]).toBe('System');
            expect(input).toEqual(original);
            expectAudit('INSERT');
        });

        it('TC-17/66: Preserves explicit status and overrides submitted_by with the actor', async () => {
            const input = { ...row, status: 'Pending' as const, submitted_by: 'untrusted' };
            const original = structuredClone(input);
            await service.addData(input, ACTOR);
            expect(mutation().params[Object.keys(input).indexOf('submitted_by')]).toBe(ACTOR);
            expect(mutation().params[Object.keys(input).indexOf('status')]).toBe('Pending');
            expect(input).toEqual(original);
            expectAudit('INSERT', ACTOR);
        });

        it('TC-72: Binds SQL-like values as parameters', async () => {
            const value = "Campus'); DELETE FROM waste_submissions; --";
            await service.addData({ ...row, main_collection_area: value });
            expect(mutation().text).not.toContain(value);
            expect(mutation().params).toContain(value);
        });

        it.each([[], null])('TC-73: Missing inserted rows (%s) throw INSERT_FAILED before audit/AI', async result => {
            tx.execute.mockResolvedValue(result);
            await expect(service.addData(row)).rejects.toMatchObject({ errorType: 'INSERT_FAILED', statusCode: 500 });
            expect(audit).not.toHaveBeenCalled();
            expect(ai).not.toHaveBeenCalled();
            expect(events.at(-1)).toBe('transaction rejected');
        });

        it('TC-18: Propagates insert failure before audit or AI', async () => {
            tx.execute.mockRejectedValue(failure);
            await expect(service.addData(row)).rejects.toBe(failure);
            expect(audit).not.toHaveBeenCalled();
            expect(ai).not.toHaveBeenCalled();
            expect(events.at(-1)).toBe('transaction rejected');
        });

        it('TC-74: Audit failure rejects transaction callback and prevents AI', async () => {
            audit.mockRejectedValue(failure);
            await expect(service.addData(row)).rejects.toBe(failure);
            expect(audit).toHaveBeenCalledWith(expect.any(Object), tx);
            expect(events.at(-1)).toBe('transaction rejected');
            expect(ai).not.toHaveBeenCalled();
        });

        it('TC-75: Transaction completion failure prevents AI after successful callback', async () => {
            dbMock.transaction.mockImplementation(async callback => {
                await callback(tx as never);
                throw failure;
            });
            await expect(service.addData(row)).rejects.toBe(failure);
            expect(audit).toHaveBeenCalled();
            expect(ai).not.toHaveBeenCalled();
        });

        it('TC-20/67: Matches mixed batch results by ID and persists every anomaly reason', async () => {
            const records = [structuredClone(row), structuredClone(otherRow)];
            tx.execute.mockResolvedValue(records);
            ai.mockResolvedValue([
                { id: 'unmatched', is_anomaly: true, anomalies: [{ column: 'x', reason: 'ignore' }] },
                { id: ID2, is_anomaly: false, anomalies: [] },
                { id: ID, is_anomaly: true, anomalies: [
                    { column: 'wet_waste_mix', reason: 'High wet waste' },
                    { column: 'dry_waste_landscape', reason: 'High dry waste' },
                ] },
            ] as never);
            anomalyInsert.mockImplementation(async () => {
                expect(events.at(-1)).toBe('transaction resolved');
                return {} as never;
            });
            const result = await service.addData([row, otherRow]);
            expect(result[0]).toMatchObject({ is_anomaly: true, anomaly_reason: 'High wet waste, High dry waste' });
            expect(result[1]).not.toHaveProperty('is_anomaly');
            expect(anomalyInsert.mock.calls.map(call => call[0])).toEqual([
                { submission_id: ID, column_name: 'wet_waste_mix', status: 'ACTIVE', reason: 'High wet waste' },
                { submission_id: ID, column_name: 'dry_waste_landscape', status: 'ACTIVE', reason: 'High dry waste' },
            ]);
        });

        it.each(['empty', 'clean', 'unmatched'])('TC-21: %s results create no anomalies', async mode => {
            ai.mockResolvedValue(mode === 'empty' ? [] : [{
                id: mode === 'unmatched' ? ID2 : ID,
                is_anomaly: mode === 'unmatched', anomalies: [{ column: 'x', reason: 'ignore' }],
            }] as never);
            await service.addData(row);
            expect(anomalyInsert).not.toHaveBeenCalled();
        });

        it('TC-76: AI failure after transaction completion is logged and the rows are returned', async () => {
            ai.mockImplementation(async () => {
                expect(events.at(-1)).toBe('transaction resolved');
                throw failure;
            });
            await expect(service.addData(row)).resolves.toMatchObject([{ id: ID }]);
            expect(logService).toHaveBeenCalledWith('DataManagementService', 'addData', 'ERROR', 'Anomaly detection failed; submission was saved', failure);
            expectAudit('INSERT');
            expect(anomalyInsert).not.toHaveBeenCalled();
        });

        it('TC-77: Later anomaly failure stops remaining post-commit inserts', async () => {
            ai.mockResolvedValue([{ id: ID, is_anomaly: true, anomalies: [
                { column: 'a', reason: 'first' }, { column: 'b', reason: 'second' }, { column: 'c', reason: 'third' },
            ] }] as never);
            anomalyInsert.mockResolvedValueOnce({} as never).mockRejectedValueOnce(failure);
            await expect(service.addData(row)).resolves.toMatchObject([{ id: ID }]);
            expect(logService).toHaveBeenCalledWith('DataManagementService', 'addData', 'ERROR', 'Anomaly detection failed; submission was saved', failure);
            expect(anomalyInsert).toHaveBeenCalledTimes(2);
            expect(events).toContain('transaction resolved');
        });

        it('Saves an empty column name when an anomaly has no specific column', async () => {
            ai.mockResolvedValue([{ id: ID, is_anomaly: true, anomalies: [{ column: null, reason: 'Unusual mix' }] }] as never);
            await service.addData(row);
            expect(anomalyInsert).toHaveBeenCalledExactlyOnceWith({ submission_id: ID, column_name: '', status: 'ACTIVE', reason: 'Unusual mix' });
        });
    });

    describe('updateData', () => {
        it('resolves old and new collection-point labels before the transaction without changing stored IDs', async () => {
            dbMock.execute.mockResolvedValueOnce([{ ...row, collection_point_id: 1 }] as never);
            selectChain.where.mockResolvedValueOnce([
                { columnName: 'collection_point_id', label: 'Collection Point', type: 'integer' },
            ]);
            selectChain.where.mockImplementationOnce(async () => {
                events.push('point lookup');
                return [{ id: 1, label: 'North Gate' }, { id: 2, label: 'South Gate' }];
            });

            await service.updateData(ID, { collection_point_id: '2' } as unknown as Partial<WasteSubmission>, ACTOR);

            expect(selectChain.from).toHaveBeenCalledWith(collectionPoint);
            expect(compile(selectChain.where.mock.calls[1]![0] as SQL).params).toEqual([1, 2]);
            expect(mutation().params).toEqual([NOW.toISOString(), '2', ID]);
            expect(audit).toHaveBeenCalledWith(expect.objectContaining({
                old_data: { 'Collection Point': 'North Gate' },
                new_data: { 'Collection Point': 'South Gate' },
            }), tx);
            expect(events).toEqual(['point lookup', 'begin', 'mutation', 'audit', 'transaction resolved']);
        });

        it('preserves null and unresolved collection-point IDs in audit records', async () => {
            dbMock.execute.mockResolvedValueOnce([{ ...row, collection_point_id: null }] as never);
            selectChain.where.mockResolvedValueOnce([]);
            selectChain.where.mockResolvedValueOnce([]);

            await service.updateData(ID, { collection_point_id: 99 } as unknown as Partial<WasteSubmission>);

            expect(audit).toHaveBeenCalledWith(expect.objectContaining({
                old_data: { collection_point_id: null },
                new_data: { collection_point_id: 99 },
            }), tx);
        });

        it('ignores equivalent numeric representations using live column metadata', async () => {
            const stored = { ...row, wet_waste_mix: '7.00', custom_metric: '7.00' };
            dbMock.execute.mockResolvedValueOnce([stored] as never);
            selectChain.where.mockResolvedValueOnce([
                { columnName: 'wet_waste_mix', label: 'Wet Waste', type: 'numeric' },
                { columnName: 'custom_metric', label: 'Custom Metric', type: 'numeric' },
                { columnName: 'waste_to_landfill', label: 'Landfill', type: 'numeric' },
            ]);

            await service.updateData(ID, {
                ...row, wet_waste_mix: 7, custom_metric: '7', waste_to_landfill: 9,
            } as WasteSubmission, ACTOR);

            expect(selectChain.from).toHaveBeenCalledWith(wasteColumns);
            expect(compile(selectChain.where.mock.calls[0]![0] as SQL).params)
                .toEqual(Object.keys(row).filter(key => !['id', 'updated_at'].includes(key)).concat('custom_metric'));
            expect(mutation().params).toEqual([NOW.toISOString(), 9, ID]);
            expect(audit).toHaveBeenCalledWith(expect.objectContaining({
                old_data: { Landfill: 4 }, new_data: { Landfill: 9 },
            }), tx);
        });

        it('rejects invalid numeric input before writing or auditing', async () => {
            dbMock.execute.mockResolvedValueOnce([{ ...row, custom_metric: '7.00' }] as never);
            selectChain.where.mockResolvedValueOnce([{ columnName: 'custom_metric', label: 'Custom Metric', type: 'numeric' }]);
            await expect(service.updateData(ID, { custom_metric: 'bad' } as Partial<WasteSubmission>))
                .rejects.toMatchObject({ errorType: 'VALIDATION_ERROR', statusCode: 400 });
            expectNoTransaction();
        });

        it('rejects fractional values for integer columns', async () => {
            dbMock.execute.mockResolvedValueOnce([{ ...row, custom_count: '7' }] as never);
            selectChain.where.mockResolvedValueOnce([
                { columnName: 'custom_count', label: 'Custom Count', type: 'integer' },
            ]);
            await expect(service.updateData(ID, { custom_count: 7.5 } as Partial<WasteSubmission>))
                .rejects.toMatchObject({ errorType: 'VALIDATION_ERROR', statusCode: 400 });
            expectNoTransaction();
        });

        it('keeps numeric-looking text distinct', async () => {
            dbMock.execute.mockResolvedValueOnce([{ ...row, batch_id: '7.00' }] as never);
            selectChain.where.mockResolvedValueOnce([{ columnName: 'batch_id', label: 'Batch ID', type: 'text' }]);
            await service.updateData(ID, { batch_id: '7' });
            expect(audit).toHaveBeenCalledWith(expect.objectContaining({
                old_data: { 'Batch ID': '7.00' }, new_data: { 'Batch ID': '7' },
            }), tx);
        });

        it('normalizes blank disposal methods to null when editing', async () => {
            prepareUpdate([]);
            const input = { main_disposal_method: '' };
            await service.updateData(ID, input);
            expect(mutation().params).toContain(null);
            expect(audit).toHaveBeenCalledWith(expect.objectContaining({
                old_data: { main_disposal_method: 'Landfill' },
                new_data: { main_disposal_method: null },
            }), tx);
            expect(input.main_disposal_method).toBe('');
        });

        it('TC-22/23/24/25/68: Updates changed fields and audits labels with raw-name fallback', async () => {
            prepareUpdate();
            const result = await service.updateData(ID, {
                wet_waste_mix: 20, dry_waste_landscape: 4, status: 'Approved', updated_at: NOW,
            }, ACTOR);
            expect(rootQuery().text).toBe('SELECT * FROM waste_submissions WHERE id = $1 LIMIT 1');
            expect(rootQuery().params).toEqual([ID]);
            expect(selectChain.from).toHaveBeenCalledWith(wasteColumns);
            expect(compile(selectChain.where.mock.calls[0]![0] as SQL).params)
                .toEqual(['wet_waste_mix', 'dry_waste_landscape', 'status']);
            expect(mutation().text).toContain('UPDATE waste_submissions SET "updated_at" = $1');
            expect(mutation().params).toEqual([NOW.toISOString(), 20, 4, ID]);
            expect(result).toMatchObject({ id: ID, wet_waste_mix: 20, updated_at: NOW.toISOString() });
            expect(audit).toHaveBeenCalledWith({
                performed_by: ACTOR, action_type: 'UPDATE', record_id: ID,
                old_data: { 'Wet Waste': 7, dry_waste_landscape: 3 },
                new_data: { 'Wet Waste': 20, dry_waste_landscape: 4 },
            }, tx);
            expect(events).toEqual(['begin', 'mutation', 'audit', 'transaction resolved']);
            expectAudit('UPDATE', ACTOR);
        });

        it.each([{}, { wet_waste_mix: 7 }, { id: ID2, created_at: 'changed', updated_at: NOW }])(
            'TC-26/27: Skips unchanged or protected-only payload %j', async payload => {
                dbMock.execute.mockResolvedValueOnce([row] as never);
                selectChain.where.mockResolvedValueOnce([]);
                expect(await service.updateData(ID, payload)).toBe(row);
                expect(dbMock.execute).toHaveBeenCalledTimes(1);
                expectNoTransaction();
            },
        );

        it('TC-78: Missing record throws NOT_FOUND before label lookup/transaction', async () => {
            dbMock.execute.mockResolvedValueOnce([] as never);
            await expect(service.updateData(ID, { wet_waste_mix: 20 })).rejects.toMatchObject({
                errorType: 'NOT_FOUND', statusCode: 404,
            });
            expect(dbMock.execute).toHaveBeenCalledTimes(1);
            expectNoTransaction();
        });

        it.each([[28, 0], [29, 1]])('TC-%s: Read failure at query %s prevents transaction', async (_id, stage) => {
            if (stage) {
                dbMock.execute.mockResolvedValueOnce([row] as never);
                selectChain.where.mockRejectedValueOnce(failure);
            } else dbMock.execute.mockRejectedValueOnce(failure);
            await expect(service.updateData(ID, { wet_waste_mix: 20 })).rejects.toBe(failure);
            expectNoTransaction();
        });

        it('TC-25/81: Missing labels use raw names and omitted actor defaults to System', async () => {
            prepareUpdate([]);
            await service.updateData(ID, { wet_waste_mix: 20 });
            expect(audit).toHaveBeenCalledWith(expect.objectContaining({
                old_data: { wet_waste_mix: 7 }, new_data: { wet_waste_mix: 20 },
            }), tx);
            expectAudit('UPDATE');
        });

        it('TC-80: Empty update result throws UPDATE_FAILED without audit', async () => {
            prepareUpdate();
            tx.execute.mockResolvedValue([]);
            await expect(service.updateData(ID, { wet_waste_mix: 20 })).rejects.toMatchObject({
                errorType: 'UPDATE_FAILED', statusCode: 500,
            });
            expect(audit).not.toHaveBeenCalled();
            expect(events.at(-1)).toBe('transaction rejected');
        });

        it.each([[79, 'update'], [82, 'audit']])('TC-%s: Propagates %s failure through transaction', async (_id, stage) => {
            prepareUpdate();
            (stage === 'update' ? tx.execute : audit).mockRejectedValue(failure);
            await expect(service.updateData(ID, { wet_waste_mix: 20 })).rejects.toBe(failure);
            expect(events.at(-1)).toBe('transaction rejected');
            if (stage === 'update') expect(audit).not.toHaveBeenCalled();
            else expect(audit).toHaveBeenCalledWith(expect.any(Object), tx);
        });
    });

    describe('addColumn', () => {
        it.each([
            ['TC-30', 'foodWaste', 'food_waste', '0', '0'],
            ['TC-31', '  Food-Waste @ Total!  ', 'food_waste__total', ' ', null],
            ['TC-83', 'Custom Metric', 'custom_metric', ' 5 ', ' 5 '],
            ['TC-83 empty', 'Empty Default', 'empty_default', '', null],
        ])('%s/32/33: Normalizes name/default and runs function plus audit in one tx',
            async (_case, label, name, value, expectedDefault) => {
                await service.addColumn(label, 'numeric', value!, ACTOR);
                expect(selectChain.from).toHaveBeenCalledWith(wasteColumns);
                expect(selectChain.limit).toHaveBeenCalledWith(1);
                const condition = compile(selectChain.where.mock.calls[0]![0] as SQL);
                expect(condition.params).toEqual([label, false]);
                expect(mutation().text).toContain('SELECT add_waste_data_column(');
                expect(mutation().params).toEqual([name, 'numeric', expectedDefault, label]);
                expect(mutation(1).text).toContain('UPDATE waste_columns SET unit =');
                expect(mutation(1).params).toEqual(['', name]);
                expectAudit('ADD COLUMN', ACTOR);
                expect(audit).toHaveBeenCalledWith(expect.objectContaining({ record_id: label }), tx);
                expect(events).toEqual(['begin', 'mutation', 'mutation', 'audit', 'transaction resolved']);
                expect(dbMock.execute).not.toHaveBeenCalled();
            },
        );

        it('saves a trimmed unit in column metadata', async () => {
            await service.addColumn('Food Waste', 'numeric', '', ACTOR, ' kg ');
            expect(mutation(1).params).toEqual(['kg', 'food_waste']);
            expectAudit('ADD COLUMN', ACTOR);
        });

        it('rejects invalid units before creating a column', async () => {
            await expect(service.addColumn('Food Waste', 'numeric', '', ACTOR, 42)).rejects.toMatchObject({
                errorType: 'VALIDATION_ERROR', statusCode: 400,
            });
            await expect(service.addColumn('Food Waste', 'numeric', '', ACTOR, 'x'.repeat(21))).rejects.toMatchObject({
                errorType: 'VALIDATION_ERROR', statusCode: 400,
            });
            expectNoTransaction();
        });

        it('rolls back if column metadata is missing after the database function runs', async () => {
            tx.execute.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
            await expect(service.addColumn('Food Waste', 'numeric', '', ACTOR, 'kg')).rejects.toMatchObject({
                errorType: 'INSERT_FAILED', statusCode: 500,
            });
            expect(audit).not.toHaveBeenCalled();
            expect(events.at(-1)).toBe('transaction rejected');
        });

        it('TC-34: Inactive column precheck rejects recoverable column before transaction', async () => {
            selectChain.limit.mockResolvedValue([{ label: 'Food Waste', isActive: false }]);
            await expect(service.addColumn('Food Waste', 'numeric', '', ACTOR)).rejects.toMatchObject({
                errorType: 'VALIDATION_ERROR', statusCode: 400, message: 'A column with the same name is recoverable',
            });
            expectNoTransaction();
        });

        it('TC-84: Inactive-column lookup failure prevents mutation', async () => {
            selectChain.limit.mockRejectedValue(failure);
            await expect(service.addColumn('Food Waste', 'numeric', '', ACTOR)).rejects.toBe(failure);
            expectNoTransaction();
        });

        it.each([['TC-35', '23505'], ['TC-36', 'XX000']])('%s: Propagates database function error %s', async (_case, code) => {
            const error = Object.assign(new Error('RPC failed'), { code });
            tx.execute.mockRejectedValue(error);
            await expect(service.addColumn('Food Waste', 'numeric', '', ACTOR)).rejects.toBe(error);
            expect(audit).not.toHaveBeenCalled();
            expect(events.at(-1)).toBe('transaction rejected');
        });

        it('TC-85: Audit failure rejects transaction callback', async () => {
            audit.mockRejectedValue(failure);
            await expect(service.addColumn('Food Waste', 'numeric', '', ACTOR)).rejects.toBe(failure);
            expect(audit).toHaveBeenCalledWith(expect.any(Object), tx);
            expect(events.at(-1)).toBe('transaction rejected');
        });
    });

    describe('dropAllowedColumn', () => {
        it('TC-37/38/39: Deactivates column and audits returned label using one tx', async () => {
            await service.dropAllowedColumn('wet_waste_mix', ACTOR);
            expect(tx.update).toHaveBeenCalledWith(wasteColumns);
            expect(updateChain.set).toHaveBeenCalledWith({ isActive: false, deactivatedAt: NOW });
            expect(compile(updateChain.where.mock.calls[0]![0] as SQL).params).toEqual(['wet_waste_mix']);
            expect(updateChain.returning).toHaveBeenCalledWith({ label: wasteColumns.label });
            expectAudit('DROP COLUMN', ACTOR);
            expect(audit).toHaveBeenCalledWith(expect.objectContaining({ record_id: 'Wet Waste' }), tx);
            expect(events).toEqual(['begin', 'mutation', 'audit', 'transaction resolved']);
            expect(dbMock.execute).not.toHaveBeenCalled();
        });

        it('TC-69: Missing column throws NOT_FOUND without audit', async () => {
            updateChain.returning.mockResolvedValue([]);
            await expect(service.dropAllowedColumn('missing', ACTOR)).rejects.toMatchObject({
                errorType: 'NOT_FOUND', statusCode: 404,
            });
            expect(audit).not.toHaveBeenCalled();
        });

        it.each([['TC-40', 'update'], ['TC-86', 'audit']])('%s: Propagates %s failure through transaction', async (_case, stage) => {
            (stage === 'update' ? updateChain.returning : audit).mockRejectedValue(failure);
            await expect(service.dropAllowedColumn('wet_waste_mix', ACTOR)).rejects.toBe(failure);
            expect(events.at(-1)).toBe('transaction rejected');
            if (stage === 'update') expect(audit).not.toHaveBeenCalled();
            else expect(audit).toHaveBeenCalledWith(expect.any(Object), tx);
        });
    });

    describe.each([false, true])('deletion (batch=%s)', batch => {
        const cases = batch
            ? { success: 'TC-47/48/49', actor: 'TC-94', missing: 'TC-90',
                recovery: 'TC-51', delete: 'TC-50/52', audit: 'TC-93' }
            : { success: 'TC-41/42/43', actor: 'TC-89', missing: 'TC-44',
                recovery: 'TC-45', delete: 'TC-46/87', audit: 'TC-88' };
        const remove = (actor?: string) => batch
            ? service.deleteMultipleData([ID, ID2], actor)
            : service.deleteData(ID, actor);
        const records = batch ? [row, otherRow] : [row];

        it(cases.success + ': Deletes, creates audit, then recovers using the returned audit ID', async () => {
            prepareDelete(batch);
            expect(await remove(ACTOR)).toBe(true);
            expect(mutation().text).toMatch(/^DELETE FROM waste_submissions WHERE id.* RETURNING \*$/);
            expect(mutation().params).toEqual(batch ? [ID, ID2] : [ID]);
            records.forEach((record, index) => {
                expect(mutation(index + 1).text).toMatch(/^INSERT INTO waste_submissions_recovery .*delete_log_id.* VALUES/);
                expect(mutation(index + 1).params).toEqual([...Object.values(record), DELETE_ID]);
            });
            expectAudit('DELETE', ACTOR);
            expect(audit).toHaveBeenCalledWith({
                performed_by: ACTOR, action_type: 'DELETE', record_id: batch ? [ID, ID2] : ID,
            }, tx);
            expect(events).toEqual([
                'begin', 'mutation', 'audit', ...Array(records.length).fill('mutation'), 'transaction resolved',
            ]);
            expect(dbMock.execute).not.toHaveBeenCalled();
        });

        it(cases.actor + ': Defaults actor to System', async () => {
            prepareDelete(batch);
            await remove();
            expectAudit('DELETE');
        });

        it(cases.missing + ': No deleted rows throws NOT_FOUND without audit or recovery', async () => {
            tx.execute.mockResolvedValueOnce([]);
            await expect(remove()).rejects.toMatchObject({ errorType: 'NOT_FOUND', statusCode: 404 });
            expect(tx.execute).toHaveBeenCalledTimes(1);
            expect(dbMock.execute).not.toHaveBeenCalled();
            expect(audit).not.toHaveBeenCalled();
            expect(events.at(-1)).toBe('transaction rejected');
        });

        for (const stage of ['delete', 'audit', 'recovery'] as const) {
            it(cases[stage] + ': Stops on ' + stage + ' failure and rejects the transaction', async () => {
                prepareDelete(batch);
                if (stage === 'delete') tx.execute.mockReset().mockRejectedValueOnce(failure);
                if (stage === 'audit') audit.mockRejectedValue(failure);
                if (stage === 'recovery') tx.execute.mockRejectedValueOnce(failure);
                await expect(remove()).rejects.toBe(failure);
                expect(dbMock.execute).not.toHaveBeenCalled();
                expect(events.at(-1)).toBe('transaction rejected');
                expect(tx.execute).toHaveBeenCalledTimes(stage === 'recovery' ? 2 : 1);
                if (stage === 'delete') expect(audit).not.toHaveBeenCalled();
                else expect(audit).toHaveBeenCalledWith(expect.any(Object), tx);
            });
        }

        it('Recovery uses the deleted version and the ID returned by logAction', async () => {
            const deleted = { ...row, wet_waste_mix: 99, batch_id: 'latest' };
            const generatedId = '44444444-4444-4444-8444-444444444444';
            tx.execute.mockResolvedValueOnce([deleted]);
            audit.mockResolvedValueOnce({ id: generatedId } as never);
            await remove();
            expect(mutation(1).params).toEqual([...Object.values(deleted), generatedId]);
            expect(audit.mock.calls[0]![0]).not.toHaveProperty('id');
            expect(dbMock.execute).not.toHaveBeenCalled();
        });
    });

    describe('deleteMultipleData', () => {
        it('TC-53: Empty IDs skip database work and auditing', async () => {
            expect(await service.deleteMultipleData([])).toBe(true);
            expect(dbMock.execute).not.toHaveBeenCalled();
            expectNoTransaction();
        });

        it('TC-70: Partial matches audit and recover only the returned deleted IDs', async () => {
            tx.execute.mockResolvedValueOnce([row]);
            await service.deleteMultipleData([ID, ID2]);
            expect(tx.execute).toHaveBeenCalledTimes(2);
            expect(mutation().params).toEqual([ID, ID2]);
            expect(mutation(1).params).toEqual([...Object.values(row), DELETE_ID]);
            expect(audit).toHaveBeenCalledWith(expect.objectContaining({ record_id: [ID] }), tx);
            expect(dbMock.execute).not.toHaveBeenCalled();
        });

        it('TC-91: Duplicate requested IDs produce one audited ID and recovery row', async () => {
            tx.execute.mockResolvedValueOnce([row]);
            await service.deleteMultipleData([ID, ID]);
            expect(tx.execute).toHaveBeenCalledTimes(2);
            expect(mutation().params).toEqual([ID, ID]);
            expect(audit).toHaveBeenCalledWith(expect.objectContaining({ record_id: [ID] }), tx);
        });

        it('TC-92: Later recovery failure rejects the transaction containing delete and audit', async () => {
            tx.execute.mockResolvedValueOnce([row, otherRow])
                .mockResolvedValueOnce([]).mockRejectedValueOnce(failure);
            await expect(service.deleteMultipleData([ID, ID2])).rejects.toBe(failure);
            expect(tx.execute).toHaveBeenCalledTimes(3);
            expect(mutation().text).toContain('DELETE FROM waste_submissions');
            expect(mutation(2).text).toContain('INSERT INTO waste_submissions_recovery');
            expectAudit('DELETE');
            expect(events.at(-1)).toBe('transaction rejected');
        });
    });

    describe('getSummaryByYear', () => {
        const yearData = [row, { ...otherRow, date: '2025-01-20' }, { ...row, date: '2025-02-10' }];

        it('fetches approved records in the year, using input columns only and stable pagination', async () => {
            const q = readQuery({ data: yearData });
            await service.getSummaryByYear('2025');
            expect(q.select).toHaveBeenCalledWith('id,date,wet_waste_mix,dry_waste_landscape,food_waste_compost_open_air,food_waste_anaerobic_digestion,green_waste_compost_open_air,textile_waste_recycled_reused,waste_separated_collected,used_cooking_oil');
            expect(q.eq).toHaveBeenCalledWith('status', 'Approved');
            expect(q.gte).toHaveBeenCalledWith('date', '2025-01-01');
            expect(q.lte).toHaveBeenCalledWith('date', '2025-12-31');
            expect(q.order).toHaveBeenCalledWith('id', { ascending: true });
            expect(q.range).toHaveBeenCalledWith(0, 499);
        });

        it('derives monthly and annual weights despite inconsistent stored totals', async () => {
            readQuery({ data: yearData });
            const result = await service.getSummaryByYear('2025');
            expect(result).toMatchSnapshot();
            expect(result.months[0]).toMatchObject({
                foodWaste: 30, greenWaste: 16, textileWaste: 4, recyclables: 30,
                wetWaste: 14, dryWaste: 6, wasteComposted: 80, wasteToLandfill: 20,
                greenWasteOpenAir: 16, foodWasteAnaerobic: 10, foodWasteOpenAir: 20, totalWeight: 80,
            });
            expect(result.totals).toEqual({ categories: { foodWaste: 45, greenWaste: 24, textileWaste: 6, recyclables: 45 }, grandTotal: 120 });
        });

        it('returns twelve ordered zero months for an empty year', async () => {
            readQuery({ data: [] });
            const result = await service.getSummaryByYear('2025');
            expect(result.months.map(month => month.month)).toEqual([
                'January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December',
            ]);
            result.months.forEach((month, index) => {
                expect(month.monthIndex).toBe(index);
                for (const [key, value] of Object.entries(month)) {
                    if (key !== 'month' && key !== 'monthIndex') expect(value).toBe(0);
                }
            });
            expect(result.totals.grandTotal).toBe(0);
        });

        it('supports numeric strings and missing input weights without derived columns', async () => {
            readQuery({ data: [{ date: '2025-01-15', food_waste_compost_open_air: null, wet_waste_mix: '2.5' }] });
            const result = await service.getSummaryByYear('2025');
            expect(result.months[0]).toMatchObject({ foodWaste: 0, wetWaste: 2.5, greenWaste: 0, wasteToLandfill: 2.5 });
        });

        it('rejects malformed input weights', async () => {
            readQuery({ data: [{ ...row, food_waste_anaerobic_digestion: 'invalid' }] });
            await expect(service.getSummaryByYear('2025')).rejects.toMatchObject({ statusCode: 400 });
        });

        it('uses UTC January/December boundaries and skips invalid dates', async () => {
            readQuery({ data: [{ ...row, date: 'invalid' }, { ...row, date: '2025-01-01' }, { ...row, date: '2025-12-31' }] });
            const result = await service.getSummaryByYear('2025');
            expect(result.months[0]!.foodWaste).toBe(15);
            expect(result.months[11]!.foodWaste).toBe(15);
            expect(result.months.slice(1, 11).every(month => month.foodWaste === 0)).toBe(true);
        });

        it('totals only requested categories, deduplicating selection and excluding oil', async () => {
            readQuery({ data: [{ ...row, used_cooking_oil: 999 }] });
            const result = await service.getSummaryByYear('2025', ['textileWaste', 'textileWaste']);
            expect(result.months[0]!.totalWeight).toBe(2);
            expect(result.totals).toEqual({ categories: { textileWaste: 2 }, grandTotal: 2 });
        });

        it('supports public subsets and no enabled categories', async () => {
            readQuery({ data: [row] });
            const subset = await service.getSummaryByYear('2025', ['foodWasteOpenAir', 'greenWasteOpenAir']);
            expect(subset.totals.grandTotal).toBe(18);
            const empty = await service.getSummaryByYear('2025', []);
            expect(empty.totals).toEqual({ categories: {}, grandTotal: 0 });
            expect(empty.months.every(month => month.totalWeight === 0)).toBe(true);
        });

        it('gives equivalent totals for diversion and treatment breakdowns', async () => {
            readQuery({ data: [row] });
            const result = await service.getSummaryByYear('2025', ['foodWasteOpenAir', 'foodWasteAnaerobic', 'greenWasteOpenAir', 'textileWaste', 'recyclables']);
            expect(result.months[0]!.totalWeight).toBe(40);
            expect(result.totals.grandTotal).toBe(40);
        });

        it('reads past the first page and maintains decimal precision', async () => {
            const q = readQuery({ data: [] });
            const first = Array.from({ length: 500 }, () => ({ date: '2025-01-01', textile_waste_recycled_reused: '0.01' }));
            q.then = (resolve, reject) => Promise.resolve(q.range.mock.calls.length === 1 ? { data: first } : { data: [first[0]] }).then(resolve, reject);
            const result = await service.getSummaryByYear('2025', ['textileWaste']);
            expect(q.range.mock.calls).toEqual([[0, 499], [500, 999]]);
            expect(result.totals.grandTotal).toBe(5.01);
            expect(result.months[0]!.totalWeight).toBe(5.01);
        });

        it('preloads annual category totals and every tab total in one yearly read', async () => {
            const q = readQuery({ data: yearData });
            const result = await service.getSummaryByYear('2025');
            expect(q.range).toHaveBeenCalledTimes(1);
            expect(result.categoryTotals).toEqual({ foodWaste: 45, greenWaste: 24, textileWaste: 6, recyclables: 45,
                greenWasteOpenAir: 24, foodWasteAnaerobic: 15, foodWasteOpenAir: 30 });
            for (const tab of ['diversion', 'recycled', 'breakdown'] as const) {
                expect(result.breakdowns[tab].grandTotal).toBe(120);
                expect(result.breakdowns[tab].monthlyTotals).toEqual([80, 40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
            }
        });

        it('precomputes public totals excluding hidden categories in each tab', async () => {
            readQuery({ data: yearData });
            const result = await service.getSummaryByYear('2025', undefined, {
                diversion: ['foodWasteOpenAir'], recycled: ['textileWaste', 'recyclables'], breakdown: [],
            });
            expect(result.breakdowns.diversion.grandTotal).toBe(30);
            expect(result.breakdowns.diversion.monthlyTotals[0]).toBe(20);
            expect(result.breakdowns.recycled.grandTotal).toBe(51);
            expect(result.breakdowns.breakdown.grandTotal).toBe(0);
            expect(result.breakdowns.breakdown.monthlyTotals.every(total => total === 0)).toBe(true);
        });

        it('counts each food waste treatment once when a legacy diversion selection overlaps', async () => {
            readQuery({ data: yearData });
            const result = await service.getSummaryByYear('2025', undefined, {
                diversion: ['foodWaste', 'foodWasteAnaerobic', 'foodWasteOpenAir'],
            });
            expect(result.breakdowns.diversion.grandTotal).toBe(45);
            expect(result.breakdowns.diversion.monthlyTotals[0]).toBe(30);
        });

        it.each([null, [], 'invalid', { bad: [] }, { diversion: ['unknown'] }, { recycled: null }])(
            'rejects invalid breakdown groups %j before fetching', async groups => {
                await expect(service.getSummaryByYear('2025', undefined, groups)).rejects.toMatchObject({ statusCode: 400 });
                expect(supabaseClient.from).not.toHaveBeenCalled();
            });

        it('rejects invalid categories and years before fetching', async () => {
            await expect(service.getSummaryByYear('2025', ['usedCookingOil'])).rejects.toMatchObject({ statusCode: 400 });
            await expect(service.getSummaryByYear('bad')).rejects.toMatchObject({ statusCode: 400 });
            expect(supabaseClient.from).not.toHaveBeenCalled();
        });

        it.each(['envelope', 'rejection'])('propagates Supabase %s errors', async mode => {
            readQuery({ data: null, error: mode === 'envelope' ? failure : null }, mode === 'rejection' ? failure : undefined);
            await expect(service.getSummaryByYear('2025')).rejects.toBe(failure);
        });
    });

    describe('regressions for reported defects', () => {
        // These tests assert desired behavior; remaining failures identify unfixed defects.
        describe('empty insertion', () => {
            let error: unknown;
            beforeEach(async () => { error = await service.addData([]).catch(reason => reason); });
            it('TC-96: Rejects empty insertion with intentional validation before transaction', () => {
                expect(error).toBeInstanceOf(ApplicationError);
                expect(dbMock.transaction).not.toHaveBeenCalled();
            });
        });

        describe('heterogeneous batch', () => {
            it('TC-97: Preserves later fields and uses DEFAULT in earlier rows', async () => {
                tx.execute.mockResolvedValueOnce([{ column_name: 'extra_metric' }]);
                await service.addData([row, { ...otherRow, extra_metric: 15 }] as WasteSubmission[]);
                const lookup = mutation();
                const insertion = mutation(1);
                expect(lookup.text).toContain("attrelid = 'waste_submissions'::regclass");
                expect(lookup.params).toEqual(['extra_metric']);
                expect(insertion.text).toContain('"extra_metric"');
                expect(insertion.text).toContain(', DEFAULT), (');
                expect(insertion.params).toEqual([...Object.values({ ...row, submitted_by: 'System' }),
                    ...Object.values({ ...otherRow, submitted_by: 'System' }), 15]);
                expectAudit('INSERT');
            });

            it('TC-97: Uses DEFAULT when a field exists only in the first row', async () => {
                tx.execute.mockResolvedValueOnce([{ column_name: 'extra_metric' }]);
                await service.addData([{ ...row, extra_metric: 15 }, otherRow] as WasteSubmission[]);
                expect(mutation(1).text).toContain(', DEFAULT) RETURNING *');
                expect(mutation(1).params).toEqual([...Object.values({ ...row, submitted_by: 'System' }), 15,
                    ...Object.values({ ...otherRow, submitted_by: 'System' })]);
            });

            it.each([null, undefined])('TC-97: Handles explicit %s separately from an omitted field', async value => {
                tx.execute.mockResolvedValueOnce([{ column_name: 'extra_metric' }]);
                await service.addData([row, { ...otherRow, extra_metric: value }] as WasteSubmission[]);
                const insertion = mutation(1);
                expect(insertion.text.match(/\bDEFAULT\b/g)).toHaveLength(value === null ? 1 : 2);
                expect(insertion.params).not.toContain(undefined);
                if (value === null) expect(insertion.params.at(-1)).toBeNull();
            });

            it('TC-97: Rejects unknown dynamic columns before insert or audit', async () => {
                const unknown = 'unknown"; DROP TABLE waste_submissions; --';
                tx.execute.mockResolvedValueOnce([]);
                await expect(service.addData([row, { ...otherRow, [unknown]: 15 }] as WasteSubmission[]))
                    .rejects.toMatchObject({ errorType: 'VALIDATION_ERROR', statusCode: 400 });
                expect(mutation().params).toEqual([unknown]);
                expect(mutation().text).not.toContain(unknown);
                expect(tx.execute).toHaveBeenCalledTimes(1);
                expect(audit).not.toHaveBeenCalled();
                expect(ai).not.toHaveBeenCalled();
                expect(events.at(-1)).toBe('transaction rejected');
            });

            it('TC-97: Column validation failure prevents insert, audit and AI', async () => {
                tx.execute.mockRejectedValueOnce(failure);
                await expect(service.addData([row, { ...otherRow, extra_metric: 15 }] as WasteSubmission[]))
                    .rejects.toBe(failure);
                expect(tx.execute).toHaveBeenCalledTimes(1);
                expect(audit).not.toHaveBeenCalled();
                expect(ai).not.toHaveBeenCalled();
            });

            it('TC-97: Insert constraint failure rejects the batch before audit and AI', async () => {
                tx.execute.mockResolvedValueOnce([{ column_name: 'extra_metric' }])
                    .mockRejectedValueOnce(failure);
                await expect(service.addData([row, { ...otherRow, extra_metric: null }] as WasteSubmission[]))
                    .rejects.toBe(failure);
                expect(tx.execute).toHaveBeenCalledTimes(2);
                expect(audit).not.toHaveBeenCalled();
                expect(ai).not.toHaveBeenCalled();
                expect(events.at(-1)).toBe('transaction rejected');
            });
        });

        describe('identifier escaping', () => {
            let sql: ReturnType<typeof mutation>;
            beforeEach(async () => {
                tx.execute.mockResolvedValueOnce([{ column_name: 'custom"metric' }]);
                await service.addData({ ...row, 'custom"metric': 15 } as WasteSubmission);
                sql = mutation(1);
            });
            // Dynamic names must exist in the database and use identifier escaping.
            it('TC-98: Escapes embedded quotes in dynamic SQL identifiers', () => {
                expect(sql.text).toContain('"custom""metric"');
            });
        });

        describe('strict comparison', () => {
            it.each([
                [0, false], [false, 0], [null, 0], ['7', 7], [0, ''], [false, 'false'],
            ])('TC-99: Does not suppress a change from %j to %j', async (previous, next) => {
                dbMock.execute.mockResolvedValueOnce([{ ...row, wet_waste_mix: previous }] as never);
                selectChain.where.mockResolvedValueOnce([]);
                await service.updateData(ID, { wet_waste_mix: next } as unknown as Partial<WasteSubmission>);
                expectAudit('UPDATE');
                expect(mutation().params).toEqual([NOW.toISOString(), next, ID]);
                expect(audit).toHaveBeenCalledWith(expect.objectContaining({
                    old_data: { wet_waste_mix: previous },
                    new_data: { wet_waste_mix: next },
                }), tx);
            });
        });

        describe.each([false, true])('concurrent deletion (batch=%s)', batch => {
            const remove = () => batch ? service.deleteMultipleData([ID, ID2]) : service.deleteData(ID);

            it('TC-100: A record deleted by another request yields NOT_FOUND before recovery', async () => {
                tx.execute.mockResolvedValueOnce(Object.assign([], { count: 0 }));
                await expect(remove()).rejects.toMatchObject({ errorType: 'NOT_FOUND', statusCode: 404 });
                expect(tx.execute).toHaveBeenCalledTimes(1);
                expect(mutation().text).toMatch(/^DELETE FROM waste_submissions WHERE id.* RETURNING \*$/);
                expect(dbMock.execute).not.toHaveBeenCalled();
                expect(audit).not.toHaveBeenCalled();
                expect(events.at(-1)).toBe('transaction rejected');
            });

            it('TC-100: A second deletion reports NOT_FOUND and never attempts duplicate recovery', async () => {
                tx.execute.mockReset()
                    .mockResolvedValueOnce(batch ? [row, otherRow] : [row])
                    .mockResolvedValueOnce([]);
                if (batch) tx.execute.mockResolvedValueOnce([]);
                tx.execute.mockResolvedValueOnce([]);
                expect(await remove()).toBe(true);
                await expect(remove()).rejects.toMatchObject({ errorType: 'NOT_FOUND', statusCode: 404 });
                expect(audit).toHaveBeenCalledTimes(1);
                expect(tx.execute).toHaveBeenCalledTimes(batch ? 4 : 3);
                expect(dbMock.execute).not.toHaveBeenCalled();
            });
        });
    });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import kpiService from '../../services/kpiService.js';
import { db } from '../../config/databaseConnection.js';
import { kpiTarget, wasteColumns, wasteSubmissions } from '../../db/schema.js';
import type { KpiInput } from '../../types/kpi.js';
import { PgDialect } from 'drizzle-orm/pg-core';

vi.mock('../../config/databaseConnection.js', () => ({ db: { select: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn() } }));
vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(), LogLevels: { DEBUG: 'DEBUG', INFO: 'INFO', WARN: 'WARN', ERROR: 'ERROR' },
}));

const input: KpiInput = {
    title: '  Recycling  ', category: '  Waste  ', unit: '  kg  ', targetValue: 100,
    startDate: '2026-01-01', endDate: '2026-01-03', metricKey: 'submissions',
    aggregation: 'count', collectionPointId: null, disposalMethod: '',
};
const row: typeof kpiTarget.$inferSelect = {
    ...input, id: 7, createdAt: new Date('2026-01-01T00:00:00Z'), title: 'Recycling', category: 'Waste', unit: 'kg',
    metricKey: null, collectionPointId: null, disposalMethod: null, archived: false,
};
const metricRow = { columnName: 'weight', type: 'numeric', isActive: true };
const rejected = new Error('database unavailable');
const dialect = new PgDialect();
function querySql(value: unknown) {
    return dialect.sqlToQuery(value as Parameters<typeof dialect.sqlToQuery>[0]);
}

function chain(result: unknown = []) {
    const query = {
        from: vi.fn(), where: vi.fn(), groupBy: vi.fn(), orderBy: vi.fn(),
        values: vi.fn(), set: vi.fn(), returning: vi.fn(),
    };
    Object.values(query).forEach(fn => fn.mockReturnValue(query));
    query.where.mockImplementation(() => query);
    query.orderBy.mockImplementation(() => Promise.resolve(result));
    query.returning.mockImplementation(() => Promise.resolve(result));
    // Awaiting a select().from().where() query (column or target lookup).
    (query as typeof query & { then: Function }).then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
    return query;
}

const select = vi.mocked(db.select);
const insert = vi.mocked(db.insert);
const update = vi.mocked(db.update);
const remove = vi.mocked(db.delete);

function selections(...queries: ReturnType<typeof chain>[]) {
    queries.forEach(query => select.mockReturnValueOnce(query as never));
}
function observations(points: { date: string; value: number | string | null; count: number | string }[] = []) {
    return chain(points);
}
function create(stored = row) {
    const query = chain([stored]);
    insert.mockReturnValueOnce(query as never);
    return query;
}
function edit(stored = row) {
    const query = chain([stored]);
    update.mockReturnValueOnce(query as never);
    return query;
}

beforeEach(() => { vi.resetAllMocks(); });
afterEach(() => { vi.useRealTimers(); });

describe('KpiService validation and creation', () => {
    it.each([
        undefined, {}, { ...input, title: 1 }, { ...input, metricKey: null },
         { ...input, collectionPointId: 0 }, { ...input, collectionPointId: '1' }, { ...input, title: ' ' },
        { ...input, category: '\t' }, { ...input, unit: '' },
        ...[0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '10'].map(targetValue => ({ ...input, targetValue })),
        { ...input, startDate: 'yesterday' }, { ...input, endDate: '2025-12-31' },
        { ...input, aggregation: 'median' }, { ...input, aggregation: 'sum' },
        { ...input, metricKey: 'weight', aggregation: 'count' },
    ])('TC-01–06: rejects malformed required input before mutation (%j)', async candidate => {
        await expect(kpiService.createKpiTarget(candidate as KpiInput)).rejects.toMatchObject({ statusCode: 400 });
        expect(insert).not.toHaveBeenCalled();
    });

    it('TC-04,29–30,32: accepts same-day range, trims fields, stores null filters and enriches the inserted row', async () => {
        const stored = { ...row, startDate: '2026-01-01', endDate: '2026-01-01' };
        const write = create(stored);
        selections(observations());
        const result = await kpiService.createKpiTarget({ ...input, endDate: input.startDate });
        expect(write.values).toHaveBeenCalledWith(expect.objectContaining({
            title: 'Recycling', category: 'Waste', unit: 'kg', metricKey: null,
             collectionPointId: null, disposalMethod: null, archived: false,
        }));
        expect(result).toMatchObject({ id: '7', currentValue: 0, status: 'Behind' });
    });

    it.each(['numeric', 'integer'])('TC-07,31: accepts active %s metric and selected filters', async type => {
        selections(chain([{ ...metricRow, type }]), observations());
         const write = create({ ...row, metricKey: 'weight', aggregation: 'sum', collectionPointId: 1, disposalMethod: 'Recycling' });
         await kpiService.createKpiTarget({ ...input, metricKey: 'weight', aggregation: 'sum', collectionPointId: 1, disposalMethod: 'Recycling' });
         expect(write.values).toHaveBeenCalledWith(expect.objectContaining({ metricKey: 'weight', collectionPointId: 1, disposalMethod: 'Recycling' }));
    });

    // The SQL predicate excludes inactive columns, so both absent and inactive lookups return [].
    it.each([{ reason: 'missing', found: [] }, { reason: 'inactive', found: [] }, { reason: 'nonnumeric', found: [{ ...metricRow, type: 'text' }] }])('TC-08: rejects $reason columns', async ({ found }) => {
        selections(chain(found));
        await expect(kpiService.createKpiTarget({ ...input, metricKey: 'weight', aggregation: 'sum' })).rejects.toMatchObject({ statusCode: 400 });
        expect(insert).not.toHaveBeenCalled();
    });

    it('TC-09: propagates lookup failure without inserting', async () => {
        const lookup = chain();
        lookup.where.mockImplementationOnce(() => { throw rejected; });
        selections(lookup);
        await expect(kpiService.createKpiTarget({ ...input, metricKey: 'weight', aggregation: 'sum' })).rejects.toBe(rejected);
        expect(insert).not.toHaveBeenCalled();
    });

    it('TC-10: rejects unknown disposal method', async () => {
        await expect(kpiService.createKpiTarget({ ...input, disposalMethod: 'Ocean' as never })).rejects.toMatchObject({ statusCode: 400 });
        expect(insert).not.toHaveBeenCalled();
    });

    it('TC-10: accepts each supported disposal method', async () => {
        for (const disposalMethod of ['Landfill', 'Recycling', 'Composting', 'Anaerobic Digestion'] as const) {
            create({ ...row, disposalMethod });
            selections(observations());
            await expect(kpiService.createKpiTarget({ ...input, disposalMethod })).resolves.toMatchObject({ disposalMethod });
        }
    });

    it('TC-33–34: propagates insert and post-insert progress errors', async () => {
        const write = create();
        write.returning.mockRejectedValueOnce(rejected);
        await expect(kpiService.createKpiTarget(input)).rejects.toBe(rejected);
        create();
        const read = observations();
        read.orderBy.mockRejectedValueOnce(rejected);
        selections(read);
        await expect(kpiService.createKpiTarget(input)).rejects.toBe(rejected);
    });
});

describe('KpiService progress and live status', () => {
    async function progress(target: typeof row, points: { date: string; value: number | string | null; count: number | string }[] = []) {
        selections(chain([target]), observations(points));
        return (await kpiService.getKpiTargets())[0]!;
    }

    it('TC-11–13,16,18: reads approved in-range submissions and fills history without invented values', async () => {
        const list = chain([row]);
        const read = observations([{ date: '2026-01-02', value: '3', count: '3' }]);
        selections(list, read);
        const [result] = await kpiService.getKpiTargets();
        expect(list.from).toHaveBeenCalledWith(kpiTarget);
        expect(read.from).toHaveBeenCalledWith(wasteSubmissions);
        expect(read.where).toHaveBeenCalledOnce();
        const predicate = querySql(read.where.mock.calls[0]![0]);
        expect(predicate.sql).toContain('"status" =');
        expect(predicate.sql).toContain('"date" >=');
        expect(predicate.sql).toContain('"date" <=');
        expect(predicate.params).toEqual(['Approved', row.startDate, row.endDate]);
        expect(querySql(select.mock.calls[1]![0].value).sql).toContain('count(*)');
        expect(read.groupBy).toHaveBeenCalledWith(wasteSubmissions.date);
         expect(result).toMatchObject({ id: '7', metricKey: 'submissions', collectionPointId: null, disposalMethod: '', currentValue: 3 });
        expect(result!.historyData).toEqual([
            { date: '2026-01-01', target: 0 },
            { date: '2026-01-02', target: 50, value: 3 },
            { date: '2026-01-03', target: 100 },
        ]);
    });

    it('TC-12–15,17: sums daily metric values and computes weighted cumulative averages', async () => {
         const base = { ...row, metricKey: 'weight', collectionPointId: 1, disposalMethod: 'Recycling' as const };
        const points = [{ date: '2026-01-01', value: 10, count: 1 }, { date: '2026-01-03', value: 20, count: 3 }];
        const summed = await progress({ ...base, aggregation: 'sum' as const }, points);
        expect(summed.currentValue).toBe(30);
        expect(summed.historyData[2]!.value).toBe(30);
        const averaged = await progress({ ...base, aggregation: 'average' as const }, points);
        expect(averaged.currentValue).toBe(17.5);
        expect(averaged.historyData.map(point => point.target)).toEqual([100, 100, 100]);
        expect(averaged.historyData[1]).not.toHaveProperty('value');
        expect((await progress({ ...base, aggregation: 'average' as const })).currentValue).toBe(0);
    });

    it('TC-12–14: builds optional filter predicates and quoted sum/average expressions', async () => {
         const scoped = { ...row, metricKey: 'weight', aggregation: 'sum' as const, collectionPointId: 1, disposalMethod: 'Recycling' as const };
        const sumQuery = observations();
        selections(chain([scoped]), sumQuery);
        await kpiService.getKpiTargets();
        expect(querySql(sumQuery.where.mock.calls[0]![0]).params).toEqual([
            'Approved', row.startDate, row.endDate, 1, 'Recycling',
        ]);
        expect(querySql(sumQuery.where.mock.calls[0]![0]).sql).toContain('"collection_point_id" =');
        expect(querySql(select.mock.lastCall![0].value).sql).toContain('sum("weight"::numeric)');

        selections(chain([{ ...scoped, aggregation: 'average' }]), observations());
        await kpiService.getKpiTargets();
        expect(querySql(select.mock.lastCall![0].value).sql).toContain('avg("weight"::numeric)');
    });

    it('TC-57: converts numeric strings and treats NULL daily sums as zero', async () => {
        const result = await progress({ ...row, metricKey: 'weight', aggregation: 'sum' }, [
            { date: '2026-01-01', value: '12.5', count: '1' },
            { date: '2026-01-02', value: null, count: '2' },
            { date: '2026-01-03', value: '2.5', count: '1' },
        ]);
        expect(result.currentValue).toBe(15);
        expect(result.historyData.map(point => point.value)).toEqual([12.5, 12.5, 15]);
        expect(Number.isFinite(result.currentValue)).toBe(true);
    });

    it('TC-58: checks exact start, elapsed threshold, and end boundaries', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        expect((await progress(row)).status).toBe('On Track');
        vi.setSystemTime(new Date('2026-01-02T00:00:00Z'));
        expect((await progress(row, [{ date: '2026-01-01', value: 50, count: 50 }])).status).toBe('On Track');
        expect((await progress(row, [{ date: '2026-01-01', value: 49, count: 49 }])).status).toBe('Behind');
        vi.setSystemTime(new Date('2026-01-03T00:00:00Z'));
        expect((await progress(row, [{ date: '2026-01-02', value: 99, count: 99 }])).status).toBe('Behind');
        expect((await progress(row, [{ date: '2026-01-02', value: 100, count: 100 }])).status).toBe('Achieved');
    });

    it('TC-19–24: propagates query failure and evaluates live status against the frozen clock', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-02T00:00:00Z'));
        expect((await progress(row, [{ date: '2026-01-01', value: 100, count: 100 }])).status).toBe('Achieved');
        expect((await progress({ ...row, aggregation: 'average' }, [{ date: '2026-01-01', value: 10, count: 1 }])).status).toBe('Behind');
        expect((await progress(row, [{ date: '2026-01-01', value: 50, count: 50 }])).status).toBe('On Track');
        expect((await progress(row, [{ date: '2026-01-01', value: 49, count: 49 }])).status).toBe('Behind');
        vi.setSystemTime(new Date('2025-12-31T00:00:00Z'));
        expect((await progress(row)).status).toBe('On Track');
        vi.setSystemTime(new Date('2026-01-04T00:00:00Z'));
        expect((await progress(row)).status).toBe('Behind');
        const read = observations();
        read.orderBy.mockRejectedValueOnce(rejected);
        selections(chain([row]), read);
        await expect(kpiService.getKpiTargets()).rejects.toBe(rejected);
    });

    it('TC-25–28: lists in ID order, skips progress for empty lists and rejects if any enrichment fails', async () => {
        selections(chain([row, { ...row, id: 8 }]), observations(), observations());
        expect((await kpiService.getKpiTargets()).map(target => target.id)).toEqual(['7', '8']);
        selections(chain([]));
        expect(await kpiService.getKpiTargets()).toEqual([]);
        const fetch = chain();
        fetch.orderBy.mockRejectedValueOnce(rejected);
        selections(fetch);
        await expect(kpiService.getKpiTargets()).rejects.toBe(rejected);
        const failed = observations();
        failed.orderBy.mockRejectedValueOnce(rejected);
        selections(chain([row]), failed);
        await expect(kpiService.getKpiTargets()).rejects.toBe(rejected);
    });

    it('TC-59: preserves target order when the second progress query resolves first', async () => {
        let finishFirst!: (points: unknown[]) => void;
        let finishSecond!: (points: unknown[]) => void;
        const first = observations();
        const second = observations();
        first.orderBy.mockReturnValueOnce(new Promise(resolve => { finishFirst = resolve; }));
        second.orderBy.mockReturnValueOnce(new Promise(resolve => { finishSecond = resolve; }));
        selections(chain([row, { ...row, id: 8 }]), first, second);
        const pending = kpiService.getKpiTargets();
        await vi.waitFor(() => expect(second.orderBy).toHaveBeenCalledOnce());
        finishSecond([{ date: '2026-01-02', value: 8, count: 8 }]);
        finishFirst([{ date: '2026-01-02', value: 7, count: 7 }]);
        expect((await pending).map(target => [target.id, target.currentValue])).toEqual([['7', 7], ['8', 8]]);
    });

    it('TC-53: recalculates returned status when observations change between reads', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-02T00:00:00Z'));
        selections(chain([row]), observations([{ date: '2026-01-01', value: 10, count: 1 }]));
        expect((await kpiService.getKpiTargets())[0]!.status).toBe('Behind');
        selections(chain([row]), observations([{ date: '2026-01-01', value: 100, count: 1 }]));
        expect((await kpiService.getKpiTargets())[0]!.status).toBe('Achieved');
    });
});

describe('KpiService archiving', () => {
    it.each([true, false])('sets archived to %s without deleting or recalculating the target', async archived => {
        const write = edit({ ...row, archived });
        await expect(kpiService.setKpiTargetArchived(7, archived)).resolves.toBeUndefined();
        expect(write.set).toHaveBeenCalledWith({ archived });
        expect(querySql(write.where.mock.calls[0]![0]).params).toEqual([7]);
        expect(select).not.toHaveBeenCalled();
        expect(remove).not.toHaveBeenCalled();
    });

    it('returns the archive flag and treats legacy nulls as active', async () => {
        selections(chain([{ ...row, archived: null }, { ...row, id: 8, archived: true }]), observations(), observations());
        const results = await kpiService.getKpiTargets();
        expect(results.map(target => target.archived)).toEqual([false, true]);
    });

    it('returns 404 when archiving a missing target', async () => {
        update.mockReturnValueOnce(chain([]) as never);
        await expect(kpiService.setKpiTargetArchived(99, true)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('rejects editing an archived target', async () => {
        selections(chain([{ ...row, archived: true }]));
        await expect(kpiService.updateKpiTarget(7, { title: 'New' })).rejects.toMatchObject({ statusCode: 409 });
        expect(update).not.toHaveBeenCalled();
    });

    it('guards against a target being archived between lookup and edit', async () => {
        selections(chain([row]), chain([{ ...row, archived: true }]));
        const write = chain([]);
        update.mockReturnValueOnce(write as never);
        await expect(kpiService.updateKpiTarget(7, { title: 'New' })).rejects.toMatchObject({ statusCode: 409 });
        expect(querySql(write.where.mock.calls[0]![0]).sql).toContain('"archived" is not true');
    });
});

describe('KpiService update and delete', () => {
    it('TC-35: returns NOT_FOUND before validation or mutation', async () => {
        selections(chain([]));
        await expect(kpiService.updateKpiTarget(99, { title: '' })).rejects.toMatchObject({ statusCode: 404 });
        expect(update).not.toHaveBeenCalled();
    });

    it('TC-36–39: merges partial changes, stores normalized values and returns refreshed progress', async () => {
        const write = edit({ ...row, title: 'New', metricKey: 'weight', aggregation: 'sum' });
        // A changed metric must be validated against the column registry before the update.
        selections(chain([row]), chain([metricRow]), observations([{ date: '2026-01-02', value: 2, count: 2 }]));
        const result = await kpiService.updateKpiTarget(7, { title: ' New ', metricKey: 'weight', aggregation: 'sum' });
         expect(write.set).toHaveBeenCalledWith(expect.objectContaining({ title: 'New', unit: 'kg', metricKey: 'weight', collectionPointId: null }));
        expect(result).toMatchObject({ id: '7', title: 'New', currentValue: 2 });
        selections(chain([row]), observations());
        const unchanged = edit();
        await kpiService.updateKpiTarget(7, {});
        expect(unchanged.set).toHaveBeenCalledWith(expect.objectContaining({ title: 'Recycling', metricKey: null }));
    });

    it('TC-40: propagates validation and update failures', async () => {
        selections(chain([row]));
        await expect(kpiService.updateKpiTarget(7, { targetValue: 0 })).rejects.toMatchObject({ statusCode: 400 });
        expect(update).not.toHaveBeenCalled();
        selections(chain([row]));
        const write = edit();
        write.returning.mockRejectedValueOnce(rejected);
        await expect(kpiService.updateKpiTarget(7, {})).rejects.toBe(rejected);
    });

    it('TC-40: propagates prefetch and post-update progress failures', async () => {
        const prefetch = chain();
        prefetch.where.mockImplementationOnce(() => { throw rejected; });
        selections(prefetch);
        await expect(kpiService.updateKpiTarget(7, {})).rejects.toBe(rejected);
        expect(update).not.toHaveBeenCalled();

        const read = observations();
        read.orderBy.mockRejectedValueOnce(rejected);
        selections(chain([row]), read);
        const write = edit();
        await expect(kpiService.updateKpiTarget(7, {})).rejects.toBe(rejected);
        expect(write.returning).toHaveBeenCalledOnce();
    });

    it('TC-56: sets, switches and clears optional filters with normalized update values', async () => {
         const selected = { ...row, collectionPointId: 1, disposalMethod: 'Recycling' as const };
        selections(chain([row]), observations());
        const set = edit(selected);
         await kpiService.updateKpiTarget(7, { collectionPointId: 1, disposalMethod: 'Recycling' });
         expect(set.set).toHaveBeenCalledWith(expect.objectContaining({ collectionPointId: 1, disposalMethod: 'Recycling' }));

         const switched = { ...row, collectionPointId: 2, disposalMethod: 'Landfill' as const };
        selections(chain([selected]), observations());
        const change = edit(switched);
         await kpiService.updateKpiTarget(7, { collectionPointId: 2, disposalMethod: 'Landfill' });
         expect(change.set).toHaveBeenCalledWith(expect.objectContaining({ collectionPointId: 2, disposalMethod: 'Landfill' }));

        selections(chain([switched]), observations());
        const clear = edit(row);
         await kpiService.updateKpiTarget(7, { collectionPointId: null, disposalMethod: '' });
         expect(clear.set).toHaveBeenCalledWith(expect.objectContaining({ collectionPointId: null, disposalMethod: null }));
    });

    it('TC-41–43: deletes by ID, reports missing rows and propagates database failures', async () => {
        const deleted = chain([{ id: 7 }]);
        remove.mockReturnValueOnce(deleted as never);
        expect(await kpiService.deleteKpiTarget(7)).toBeUndefined();
        expect(deleted.where).toHaveBeenCalledOnce();
        remove.mockReturnValueOnce(chain([]) as never);
        await expect(kpiService.deleteKpiTarget(99)).rejects.toMatchObject({ statusCode: 404 });
        const failed = chain();
        failed.returning.mockRejectedValueOnce(rejected);
        remove.mockReturnValueOnce(failed as never);
        await expect(kpiService.deleteKpiTarget(7)).rejects.toBe(rejected);
    });
});

// Desired behavior: keep these as failing regression tests until the service handles them.
describe('KpiService desired unit-level regressions', () => {
    it.each(['2025-02-29', '2026-04-31', '2026-13-01'])('TC-44: rejects impossible date %s before insert', async date => {
        create();
        selections(observations());
        await expect(kpiService.createKpiTarget({ ...input, startDate: date, endDate: '2026-12-31' }))
            .rejects.toMatchObject({ statusCode: 400 });
        expect(insert).not.toHaveBeenCalled();
    });

    it('TC-45: bounds date spans over ten years before insert (proposed limit)', async () => {
        create();
        selections(observations());
        await expect(kpiService.createKpiTarget({ ...input, startDate: '2026-01-01', endDate: '2037-01-01' }))
            .rejects.toMatchObject({ statusCode: 400 });
        expect(insert).not.toHaveBeenCalled();
    });

    it('TC-45: accepts a range ending at the ten-year boundary', async () => {
        const stored = { ...row, endDate: '2036-01-01' };
        create(stored);
        selections(observations());
        await expect(kpiService.createKpiTarget({ ...input, endDate: '2036-01-01' })).resolves.toMatchObject({ endDate: '2036-01-01' });
        expect(insert).toHaveBeenCalledOnce();
    });

    it('TC-46: rejects a blank metric key without a lookup', async () => {
        selections(chain([]));
        await expect(kpiService.createKpiTarget({ ...input, metricKey: '   ', aggregation: 'sum' }))
            .rejects.toMatchObject({ statusCode: 400 });
        expect(select).not.toHaveBeenCalled();
        expect(insert).not.toHaveBeenCalled();
    });

    it.each([
        { points: [{ date: '2026-01-01', value: null, count: 0 }] },
        { points: [{ date: '2026-01-01', value: null, count: 2 }] },
    ])('TC-48: NULL or zero-count averages never return nonfinite values ($points)', async ({ points }) => {
        selections(chain([{ ...row, metricKey: 'weight', aggregation: 'average' }]), observations(points));
        const [result] = await kpiService.getKpiTargets();
        expect(Number.isFinite(result!.currentValue)).toBe(true);
        expect(result!.currentValue).toBe(0);
        expect(result!.historyData.every(point => point.value === undefined || Number.isFinite(point.value))).toBe(true);
    });

    it('TC-49: empty insert RETURNING produces a deliberate service error', async () => {
        insert.mockReturnValueOnce(chain([]) as never);
        await expect(kpiService.createKpiTarget(input)).rejects.toMatchObject({ statusCode: expect.any(Number) });
    });

    it('TC-50: empty update RETURNING produces a deliberate not-found or conflict error', async () => {
        selections(chain([row]), chain([]));
        update.mockReturnValueOnce(chain([]) as never);
        await expect(kpiService.updateKpiTarget(7, {})).rejects.toMatchObject({ statusCode: expect.any(Number) });
    });

    it.each(['count', 'sum'] as const)('TC-54: single-day %s history has a nonzero goal', async aggregation => {
        const target = { ...row, startDate: '2026-01-01', endDate: '2026-01-01', aggregation };
        selections(chain([target]), observations());
        const [result] = await kpiService.getKpiTargets();
        expect(result!.historyData).toEqual([{ date: '2026-01-01', target: 100 }]);
    });

    it('TC-55: malformed persisted date range produces a deliberate error instead of empty history', async () => {
        selections(chain([{ ...row, startDate: '2026-01-03', endDate: '2026-01-01' }]), observations());
        await expect(kpiService.getKpiTargets()).rejects.toMatchObject({ statusCode: expect.any(Number) });
    });
});

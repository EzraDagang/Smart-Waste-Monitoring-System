import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { db } from '../../config/databaseConnection.js';
import { compareWaste, fetchApprovedWasteData, getWasteSummary, rankWaste } from '../../services/wasteAnalyticsService.js';
import type { WasteDataQuery } from '../../services/wasteAnalyticsService.js';

const runQuery = vi.hoisted(() => vi.fn());
vi.mock('../../config/databaseConnection.js', async () => {
    const { drizzle } = await import('drizzle-orm/pg-proxy');
    const tx = drizzle(runQuery);
    return { db: { transaction: vi.fn(callback => callback(tx)) } };
});
vi.mock('../../utils/logger.js', () => ({}));

const staff = { user: { id: 'staff' } as User, userRole: 'admin' };
const query: WasteDataQuery = { metric: 'landfill', period: { kind: 'year', year: 2025 } };
const faculty = 'Faculty of Computer Science and Information Technology (FCSIT/FSKTM)';

beforeEach(() => {
    vi.clearAllMocks();
    runQuery.mockReset().mockResolvedValue({ rows: [] });
});

describe('waste analysis service', () => {
    const sum = { method: 'sum' } as const;
    const ranking = { aggregation: sum, groupBy: 'collectionArea', sortOrder: 'DESC', limit: 1 } as const;

    it('checks staff access for all three operations', async () => {
        await expect(getWasteSummary({}, query, sum)).rejects.toMatchObject({ statusCode: 403 });
        await expect(compareWaste({}, query, query, sum)).rejects.toMatchObject({ statusCode: 403 });
        await expect(rankWaste({}, query, ranking)).rejects.toMatchObject({ statusCode: 403 });
        expect(db.transaction).not.toHaveBeenCalled();
    });

    it('validates both scopes and the ranking options before reading', async () => {
        await expect(compareWaste(staff, query, { ...query, metric: 'unknown' }, sum)).rejects.toThrow(/metric/);
        await expect(rankWaste(staff, query, { ...ranking, limit: -1 })).rejects.toThrow(/limit/);
        await expect(rankWaste(staff, query, {
            ...ranking, groupBy: 'month', aggregation: { method: 'average', per: 'year' },
        })).rejects.toThrow(/smaller/);
        expect(db.transaction).not.toHaveBeenCalled();
    });

    it('uses a single repeatable read for a comparison', async () => {
        runQuery.mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [['2024-01-01', null, '1', '100', '100', '100', false]] })
            .mockResolvedValueOnce({ rows: [['2025-01-01', null, '1', '150', '150', '150', false]] });
        const previous = { ...query, period: { kind: 'year', year: 2024 } } as const;
        const result = await compareWaste(staff, previous, query, sum);
        expect(db.transaction).toHaveBeenCalledTimes(1);
        expect(result.change).toEqual({ absoluteChange: 0.5, percentageChange: 50, direction: 'INCREASE' });
        expect(() => JSON.stringify(result)).not.toThrow();
    });

    it('chooses the required database dimension for ranking and average per area', async () => {
        for (const load of [
            () => getWasteSummary(staff, query, { method: 'average', per: 'collectionArea' }),
            () => rankWaste(staff, query, ranking),
        ]) {
            runQuery.mockResolvedValueOnce({ rows: [] })
                .mockResolvedValueOnce({ rows: [['2025-01-01', faculty, '1', '100', '100', '100', false]] });
            expect((await load()).status).toBe('SUCCESS');
            expect(runQuery.mock.lastCall![0]).toMatch(/group by .*main_collection_area/);
        }
    });
});

describe('approved waste analytics retrieval', () => {
    it.each([{}, { userRole: 'admin' }, { ...staff, userRole: 'ptj' }, { ...staff, userRole: 'truck_driver' }])(
        'checks staff access before reading data or resolving aliases', async session => {
            await expect(fetchApprovedWasteData(session, { ...query, collectionArea: 'FSKTM' }))
                .rejects.toMatchObject({ statusCode: 403 });
            expect(db.transaction).not.toHaveBeenCalled();
        });

    it.each([
        { dataResource: 'other' }, { groupBy: 'submittedBy' }, { disposalMethod: 'all' }, { status: 'Pending' },
        { metric: 'unknown' }, { collectionArea: ' ' }, { period: { kind: 'year', year: -1 } },
    ])('rejects invalid inputs before querying %j', async input => {
        await expect(fetchApprovedWasteData(staff, { ...query, ...input } as WasteDataQuery))
            .rejects.toMatchObject({ statusCode: 400 });
        expect(db.transaction).not.toHaveBeenCalled();
    });

    it('binds canonical filters and recomputes landfill from submitted streams', async () => {
        runQuery.mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [[faculty]] })
            .mockResolvedValueOnce({ rows: [['2025-03-01', faculty, '2', '30.00', '10.00', '20.00', false]] });
        const data = await fetchApprovedWasteData(staff, {
            ...query, collectionArea: 'FSKTM', groupBy: 'collectionArea',
            dataResource: 'Form Submission', disposalMethod: 'Landfill',
        });
        expect(db.transaction).toHaveBeenCalledWith(expect.any(Function),
            { isolationLevel: 'repeatable read', accessMode: 'read only' });
        expect(runQuery.mock.calls[1]![1]).toEqual(['Approved']);
        const [sql, params] = runQuery.mock.calls[2]!;
        expect(params).toEqual(['Approved', '2025-01-01', '2025-12-31', faculty, 'Form Submission', 'Landfill']);
        expect(sql.replaceAll('"waste_submissions".', '')).toContain('"wet_waste_mix" + "dry_waste_landscape"');
        expect(sql).not.toMatch(/waste_to_landfill|submitted_by|used_cooking_oil/);
        expect(data).toMatchObject({
            metric: 'wasteToLandfill', filters: { collectionArea: faculty }, unit: 'kg', recordCount: 2,
            observations: [{ date: '2025-03-01', group: faculty, recordCount: 2,
                sumHundredths: 30, minHundredths: 10, maxHundredths: 20 }],
        });
    });

    it('keeps a recorded zero distinct from an empty result', async () => {
        const admin = { ...staff, userRole: 'super_admin' };
        expect(await fetchApprovedWasteData(admin, query)).toMatchObject({ recordCount: 0, observations: [] });
        runQuery.mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [['2025-03-01', null, '1', '0.00', '0.00', '0.00', false]] });
        expect(await fetchApprovedWasteData(admin, query)).toMatchObject({
            recordCount: 1, observations: [{ sumHundredths: 0 }],
        });
    });

    it('stops before aggregation when the area is ambiguous', async () => {
        runQuery.mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [[faculty], ['Second campus (FSKTM)']] });
        await expect(fetchApprovedWasteData(staff, { ...query, collectionArea: 'FSKTM' }))
            .rejects.toMatchObject({ errorType: 'CLARIFICATION_REQUIRED' });
        expect(runQuery).toHaveBeenCalledTimes(2);
    });

    it.each([['9007199254740992', false], ['1.2', false], [null, true], ['3', true]])(
        'rejects invalid measurements and overflow', async (sum, invalid) => {
            runQuery.mockResolvedValueOnce({ rows: [] })
                .mockResolvedValueOnce({ rows: [['2025-01-01', null, '2', sum, '0', '2', invalid]] });
            await expect(fetchApprovedWasteData(staff, query)).rejects.toMatchObject({ errorType: 'INVALID_ANALYTICS_DATA' });
        });
});

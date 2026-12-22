import { describe, expect, it, vi } from 'vitest';
import type { WasteDataset } from '../../services/wasteAnalyticsService.js';
import { wasteTrend } from '../../utils/wasteTrends.js';
import { filterChanges, filterGroups, validateThreshold, wasteDistribution } from '../../utils/wasteFilters.js';
import type { Threshold } from '../../utils/wasteFilters.js';

vi.mock('../../utils/logger.js', () => ({}));

const sum = { method: 'sum' } as const;
type Input = [string, string | null, number, ...number[]];

function dataset(rows: Input[], year = 2025): WasteDataset {
    return {
        metric: 'foodWaste', unit: 'kg', groupBy: 'collectionArea',
        period: { startDate: year + '-01-01', endDate: year + '-12-31', today: '2026-01-03', timeZone: 'Asia/Kuala_Lumpur' },
        filters: { collectionArea: undefined, dataResource: undefined, disposalMethod: undefined },
        submissionStatus: 'Approved', fetchedAt: '2026-01-03T00:00:00Z',
        recordCount: rows.reduce((sum, row) => sum + row.length - 2, 0),
        observations: rows.map(([date, group, ...weights]) => ({
            date, group, recordCount: weights.length,
            sumHundredths: weights.reduce((total, weight) => total + weight, 0),
            minHundredths: Math.min(...weights), maxHundredths: Math.max(...weights),
        })),
    };
}

describe('calendar trends', () => {
    const data = dataset([
        ['2025-01-01', 'A', 100, 200], ['2025-02-01', 'B', 0], ['2025-04-01', 'C', 300],
        ['2025-05-01', 'C', 150],
    ]);

    it('keeps missing intervals distinct from zero and compares only adjacent observations', () => {
        const trend = wasteTrend(data, 'month', sum);
        expect(trend.points).toHaveLength(12);
        expect(trend.points[1]).toMatchObject({ result: { value: 0 }, change: { percentageChange: -100 } });
        expect(trend.points[2]).toMatchObject({ result: null, change: null });
        expect(trend.points[3]?.change).toBeNull();
        expect(trend.points[4]?.change?.absoluteChange).toBe(-1.5);
        expect(trend.highest).toEqual(['2025-01', '2025-04']);
        expect(trend.lowest).toEqual(['2025-02']);
        expect(trend.overall).toMatchObject({ baseline: '2025-01', comparison: '2025-05', percentageChange: -50 });
    });

    it('excludes partial endpoints and ongoing periods from comparisons', () => {
        const range = { ...data.period, startDate: '2025-01-01', endDate: '2025-05-31', today: '2025-05-06' };
        const trend = wasteTrend({ ...data, period: range }, 'month', sum);
        expect(trend.points[4]).toMatchObject({ partial: true, result: { value: 1.5 }, change: null });
        expect(trend.overall?.comparison).toBe('2025-04');
        const quarters = wasteTrend({ ...data, period: { ...range, startDate: '2025-01-02' } }, 'quarter', sum);
        expect(quarters.points.map(point => point.partial)).toEqual([true, true]);
        expect(quarters.overall).toBeNull();
    });

    it('spans calendar years and weights averages by submission', () => {
        const mixed = dataset([['2024-02-29', 'A', 0], ['2025-10-01', 'A', 100, 200], ['2025-11-01', 'B', 600]]);
        mixed.period.startDate = '2024-01-01';
        const trend = wasteTrend(mixed, 'year', { method: 'average', per: 'submission' });
        expect(trend.points.map(point => point.result?.value)).toEqual([0, 3]);
        expect(trend.points[1]?.change).toMatchObject({ absoluteChange: 3, percentageChange: null });
        const quarterly = wasteTrend(mixed, 'quarter', sum);
        expect(quarterly.points.at(-1)).toMatchObject({ key: '2025-Q4', result: { value: 9 } });
    });

    it('reports empty history and rejects unsupported intervals', () => {
        expect(wasteTrend(dataset([]), 'month', sum)).toMatchObject({ status: 'NO_DATA', highest: [], overall: null });
        expect(() => wasteTrend(data, 'week' as never, sum)).toThrow(/interval/);
    });
});

describe('distribution', () => {
    it('keeps unassigned weight in the denominator', () => {
        const data = dataset([['2025-01-01', 'A', 10, 15], ['2025-03-01', null, 75]]);
        expect(wasteDistribution(data, 'collectionArea')).toMatchObject({
            denominator: 1, recordCount: 3, coverage: { unassignedRecords: 1, observedMonths: ['2025-01', '2025-03'] },
            entries: [{ key: 'A', value: 0.25, percentage: 25 }, { key: null, value: 0.75, percentage: 75 }],
        });
    });
    it('preserves zero weights and leaves percentages undefined when the total is zero', () => {
        const data = dataset([['2025-02-01', 'A', 0]]);
        expect(wasteDistribution(data, 'month')).toMatchObject({
            status: 'SUCCESS', denominator: 0, entries: [{ key: '2025-02', value: 0, percentage: null }],
        });
        expect(wasteDistribution(dataset([]), 'month')).toMatchObject({ status: 'NO_DATA', denominator: null });
    });
});

describe('thresholds', () => {
    const data = dataset([['2025-01-01', 'A', 100, 200], ['2025-01-02', 'B', 150], ['2025-02-02', 'C', 0]]);
    const options = { applyTo: 'group', groupBy: 'collectionArea', aggregation: sum } as const;
    it.each<[Threshold, string[]]>([
        [{ operator: 'gt', value: 1.5 }, ['A']], [{ operator: 'gte', value: 1.5 }, ['A', 'B']],
        [{ operator: 'lt', value: 1.5 }, ['C']], [{ operator: 'lte', value: 1.5 }, ['B', 'C']],
        [{ operator: 'eq', value: 1.5 }, ['B']], [{ operator: 'between', value: 0, upper: 1.5 }, ['B', 'C']],
    ])('applies %j to group totals', (threshold, expected) => {
        expect(filterGroups(data, { ...options, threshold }).entries.map(row => row.key)).toEqual(expected);
    });

    it('distinguishes no matches from no observations', () => {
        const query = { ...options, threshold: { operator: 'gt', value: 100 } } as const;
        expect(filterGroups(data, query)).toMatchObject({ status: 'SUCCESS', entries: [] });
        expect(filterGroups(dataset([]), query)).toMatchObject({ status: 'NO_DATA', entries: [] });
    });

    it('compares exact fractional means to decimal bounds', () => {
        const values = dataset([['2025-02-01', 'A', 10, 11], ['2025-03-02', 'B', 11]]);
        const result = filterGroups(values, { ...options, aggregation: { method: 'average', per: 'submission' },
            threshold: { operator: 'eq', value: 0.105 } });
        expect(result.entries.map(entry => entry.key)).toEqual(['A']);
    });

    it('uses signed reductions and reports zero baselines and unmatched groups separately', () => {
        const previous = dataset([['2024-02-02', 'A', 400], ['2024-01-01', 'B', 0], ['2024-02-01', 'D', 100]], 2024);
        const query = { applyTo: 'percentageChange', groupBy: 'collectionArea', baselinePeriod: { kind: 'year', year: 2024 },
            threshold: { operator: 'lt', value: -10 } } as const;
        const result = filterChanges(previous, data, query);
        expect(result).toMatchObject({ comparableCount: 1, zeroBaselineCount: 1, unpairedCount: 2,
            entries: [{ key: 'A', percentageChange: -25 }] });
        expect(() => filterChanges(data, data, query)).toThrow(/precede/);
    });

    it.each<Threshold>([
        { operator: 'between', value: 4, upper: 2 }, { operator: 'gt', value: -1 },
        { operator: 'eq', value: NaN }, { operator: 'lte', value: Infinity },
    ])('rejects invalid thresholds %j', threshold => {
        expect(() => validateThreshold({ ...options, threshold })).toThrow(/threshold/);
    });
});

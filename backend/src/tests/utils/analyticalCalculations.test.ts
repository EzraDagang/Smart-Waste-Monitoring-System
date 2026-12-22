import { describe, expect, it, vi } from 'vitest';
import type { WasteDataset } from '../../services/wasteAnalyticsService.js';
import { compareWasteData, rankWasteData, summarizeWaste } from '../../utils/analyticalCalculations.js';
import type { Aggregation, RankingOptions } from '../../utils/analyticalCalculations.js';

vi.mock('../../utils/logger.js', () => ({}));

const sum = { method: 'sum' } as const;
const perSubmission = { method: 'average', per: 'submission' } as const;
const ranking: RankingOptions = { aggregation: sum, groupBy: 'collectionArea', sortOrder: 'DESC', limit: 2 };

function observation(date: string, group: string | null, ...weights: number[]) {
    return {
        date, group, recordCount: weights.length,
        sumHundredths: weights.reduce((total, weight) => total + weight, 0),
        minHundredths: Math.min(...weights), maxHundredths: Math.max(...weights),
    };
}

function dataset(observations: WasteDataset['observations'], year = 2025): WasteDataset {
    return {
        metric: 'wasteToLandfill', unit: 'kg', groupBy: 'collectionArea',
        period: { startDate: year + '-01-01', endDate: year + '-12-31', today: '2025-03-06', timeZone: 'Asia/Kuala_Lumpur' },
        filters: { collectionArea: undefined, dataResource: undefined, disposalMethod: undefined },
        submissionStatus: 'Approved', fetchedAt: '2025-03-06T00:00:00Z',
        observations, recordCount: observations.reduce((count, row) => count + row.recordCount, 0),
    };
}

const data = dataset([
    observation('2025-01-01', 'A', 100, 200),
    observation('2025-01-02', 'B', 300),
    observation('2025-03-02', 'A', 400),
    observation('2025-04-01', 'C', 0),
]);

describe('waste summaries', () => {
    it('keeps per-submission statistics distinct from totals per observed group', () => {
        expect(summarizeWaste(data, sum)).toMatchObject({ status: 'SUCCESS', unit: 'kg', result: { value: 10 } });
        expect(summarizeWaste(data, { method: 'count' })).toMatchObject({ unit: 'submissions', result: { value: 5 } });
        expect(summarizeWaste(data, perSubmission).result).toMatchObject({ value: 2, sampleCount: 5 });
        expect(summarizeWaste(data, { method: 'min', per: 'submission' }).result?.value).toBe(0);
        expect(summarizeWaste(data, { method: 'max', per: 'submission' }).result?.value).toBe(4);
        expect(summarizeWaste(data, { method: 'max', per: 'month' }).result?.value).toBe(6);
        expect(summarizeWaste(data, { method: 'max', per: 'collectionArea' }).result?.value).toBe(7);
        expect(summarizeWaste(data, { method: 'average', per: 'quarter' }).result?.value).toBe(5);
    });

    it('counts a recorded zero month and skips missing months, with visible coverage', () => {
        const summary = summarizeWaste(data, { method: 'average', per: 'month' });
        expect(summary.result?.value).toBeCloseTo(10 / 3);
        expect(summary.result?.sampleCount).toBe(3);
        expect(summary.coverage).toMatchObject({
            observedMonths: ['2025-01', '2025-03', '2025-04'], requestedMonthCount: 12, includesFutureDates: true,
        });
    });

    it('excludes unlabelled rows only when a grouping requires a label', () => {
        const missing = dataset([observation('2025-01-01', null, 300)]);
        expect(summarizeWaste(missing, sum).result?.value).toBe(3);
        expect(summarizeWaste(missing, { method: 'average', per: 'collectionArea' })).toMatchObject({
            status: 'NO_DATA', recordCount: 0, result: null, coverage: { excludedUnlabelledRecords: 1 },
        });
        expect(rankWasteData(missing, ranking)).toMatchObject({ status: 'NO_DATA', entries: [] });
        expect(summarizeWaste(dataset([]), { method: 'count' })).toMatchObject({ status: 'NO_DATA', result: null });
    });

    it('requires explicit units, valid groupings and safe aggregate sizes', () => {
        expect(() => summarizeWaste(data, { method: 'average' } as Aggregation))
            .toThrow(expect.objectContaining({ errorType: 'CLARIFICATION_REQUIRED' }));
        expect(() => summarizeWaste(data, { method: 'max', per: 'dataResource' })).toThrow(/grouping/);
        const overflow = dataset([observation('2025-01-01', 'A', Number.MAX_SAFE_INTEGER), observation('2025-02-01', 'A', 1)]);
        expect(() => summarizeWaste(overflow, sum)).toThrow(/range/);
    });
});

describe('comparisons', () => {
    it.each([
        [100, 120, 20, 20, 'INCREASE'], [100, 80, -20, -20, 'DECREASE'],
        [100, 100, 0, 0, 'UNCHANGED'], [0, 100, 100, null, 'INCREASE'],
        [0, 0, 0, null, 'UNCHANGED'], [100, 0, -100, -100, 'DECREASE'],
    ] as const)('compares %i kg to %i kg', (before, after, absoluteChange, percentageChange, direction) => {
        const first = dataset([observation('2024-01-01', 'A', before * 100)], 2024);
        const second = dataset([observation('2025-01-01', 'A', after * 100)]);
        expect(compareWasteData(first, second, sum)).toMatchObject({
            status: 'SUCCESS', dimension: 'period', percentageDenominator: 'baseline',
            change: { absoluteChange, percentageChange, direction },
        });
    });

    it('uses exact ratios even when the rounded averages would be identical', () => {
        const first = dataset([observation('2024-01-01', 'A', 0, 0, 1)], 2024);
        const second = dataset([observation('2025-01-01', 'A', 0, 0, 0, 1)]);
        const result = compareWasteData(first, second, perSubmission);
        expect(result.change?.absoluteChange).toBeCloseTo(-1 / 1200, 10);
        expect(result.change?.percentageChange).toBe(-25);
        expect(compareWasteData(first, second, { method: 'count' })).toMatchObject({
            unit: 'submissions', change: { absoluteChange: 1 },
        });
    });

    it('preserves the available side when the comparison period is missing', () => {
        expect(compareWasteData(data, dataset([], 2026), sum)).toMatchObject({
            status: 'NO_DATA', change: null, baseline: { result: { value: 10 } }, comparison: { result: null },
        });
    });

    it('compares distinct areas or compatible metrics with a single changed dimension', () => {
        const first = { ...data, filters: { ...data.filters, collectionArea: 'A' } };
        const second = { ...data, filters: { ...data.filters, collectionArea: 'B' } };
        expect(compareWasteData(first, second, sum).dimension).toBe('collectionArea');
        expect(compareWasteData(data, { ...data, metric: 'foodWaste' }, sum).dimension).toBe('metric');
        expect(() => compareWasteData(first, { ...second, metric: 'foodWaste' }, sum)).toThrow(/filters/);
        expect(() => compareWasteData(data, { ...data, metric: 'wetWaste' }, sum)).toThrow(/overlap/);
        expect(() => compareWasteData(data, data, sum)).toThrow(/distinct/);
        expect(() => compareWasteData(first, data, sum)).toThrow(/both/);
    });
});

describe('rankings', () => {
    const tied = dataset([
        observation('2025-01-01', 'D', 0), observation('2025-01-01', 'C', 100),
        observation('2025-01-01', 'B', 100), observation('2025-01-01', 'A', 200),
    ]);

    it('includes ties at the cutoff, ordered by key, and skips occupied ranks', () => {
        const top = rankWasteData(tied, ranking);
        expect(top.entries.map(row => [row.rank, row.key])).toEqual([[1, 'A'], [2, 'B'], [2, 'C']]);
        const bottom = rankWasteData(tied, { ...ranking, sortOrder: 'ASC', limit: 4 });
        expect(bottom.entries.map(row => [row.rank, row.key])).toEqual([[1, 'D'], [2, 'B'], [2, 'C'], [4, 'A']]);
    });

    it('ranks by observed calendar totals with years included', () => {
        expect(rankWasteData(data, { ...ranking, groupBy: 'month', limit: 1 }).entries)
            .toMatchObject([{ key: '2025-01', value: 6 }]);
        expect(rankWasteData(data, { ...ranking, groupBy: 'quarter', sortOrder: 'ASC', limit: 1 }).entries)
            .toMatchObject([{ key: '2025-Q2', value: 0 }]);
    });

    it('compares exact averages and gives equivalent fractions identical ranks', () => {
        const averages = dataset([
            observation('2025-01-01', 'A', 0, 0, 1), observation('2025-01-01', 'B', 0, 0, 0, 1),
            observation('2025-01-01', 'C', 0, 0, 0, 0, 0, 2),
        ]);
        const result = rankWasteData(averages, { ...ranking, aggregation: perSubmission, limit: 1 });
        expect(result.entries.map(row => row.key)).toEqual(['A', 'C']);
    });

    it.each([0, -1, 1.5, 101, Infinity])('rejects invalid limit %s', limit => {
        expect(() => rankWasteData(data, { ...ranking, limit })).toThrow(/limit/);
    });
});

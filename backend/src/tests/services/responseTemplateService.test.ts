import { describe, expect, it, vi } from 'vitest';
import { buildAssistantReply } from '../../services/responseTemplateService.js';
import type { WasteDataset } from '../../services/wasteAnalyticsService.js';
import type { Analysis } from '../../types/aiAssistant.js';
import { compareWasteData, rankWasteData, summarizeWaste } from '../../utils/analyticalCalculations.js';
import { filterChanges, filterGroups, wasteDistribution } from '../../utils/wasteFilters.js';
import { wasteTrend } from '../../utils/wasteTrends.js';

vi.mock('../../utils/logger.js', () => ({}));

const aggregation = { method: 'sum' } as const;
const period = { kind: 'year', year: 2025 } as const;
const scope = { metric: 'foodWaste', period } as const;
const baselinePeriod = { kind: 'year', year: 2024 } as const;
const groupBy = 'collectionArea';

function dataset(rows: [string | null, number, string?][], year = 2025): WasteDataset {
    return {
        metric: 'foodWaste', unit: 'kg', groupBy, recordCount: rows.length,
        filters: { collectionArea: undefined, disposalMethod: undefined, dataResource: undefined },
        period: { startDate: year + '-01-01', endDate: year + '-12-31', today: '2025-05-04', timeZone: 'Asia/Kuala_Lumpur' },
        submissionStatus: 'Approved', fetchedAt: '2025-05-04T00:00:00Z',
        observations: rows.map(([group, weight, month = '01']) => ({
            date: year + '-' + month + '-01', group, recordCount: 1,
            sumHundredths: weight, minHundredths: weight, maxHundredths: weight,
        })),
    };
}

function render(analysis: Analysis) {
    const reply = buildAssistantReply({ status: analysis.result.status, model: 'test', analyses: [analysis] });
    expect(reply.analyses?.[0]).toMatchObject(analysis);
    expect(reply.message).toBe(reply.analyses?.[0]?.message);
    return reply.analyses![0]!;
}

describe('assistant presentation', () => {
    it.each([
        [100, 120, 'increase of 20 kg', 20, 20],
        [100, 80, 'decrease of 20 kg', -20, -20],
        [100, 100, 'unchanged', 0, 0],
        [100, 0, 'decrease of 100 kg', -100, -100],
        [0, 100, 'increase of 100 kg', 100, null],
        [0, 0, 'unchanged', 0, null],
        [100, null, 'Change is unavailable', null, null],
    ] as const)('preserves comparison evidence from %s to %s', (before, after, wording, delta, percent) => {
        const first = dataset([['A', before * 100]], 2024);
        const second = dataset(after === null ? [] : [['A', after * 100]]);
        const answer = render({
            name: 'compareWaste', args: { baseline: { ...scope, period: baselinePeriod }, comparison: scope, aggregation },
            result: compareWasteData(first, second, aggregation),
        });
        expect(answer.message).toContain(wording);
        expect(answer.message).toContain(before + ' kg');
        if (before === 0) expect(answer.message).toContain('baseline was zero');
        if (percent !== null) expect(answer.message).toContain(Math.abs(percent) + '%');
        expect(answer.visualisation.rows.map(row => row.value)).toEqual([before, after]);
        expect(answer.calculationDetails).toMatchObject([
            { inputs: { baseline: before, comparison: after }, result: delta, unit: 'kg' },
            { inputs: { baseline: before, comparison: after }, result: percent, unit: '%' },
        ]);
        expect(answer.warnings.join(' ')).toContain('in progress');
        expect(answer.warnings.join(' ')).toContain('1 of 12');
    });

    it('uses neutral language and names the baseline for collection area comparisons', () => {
        const data = dataset([['A', 100]]);
        const other = dataset([['B', 300]]);
        data.filters.collectionArea = 'A';
        other.filters.collectionArea = 'B';
        const answer = render({ name: 'compareWaste', args: {
            baseline: { ...scope, collectionArea: 'A' }, comparison: { ...scope, collectionArea: 'B' }, aggregation,
        }, result: compareWasteData(data, other, aggregation) });
        expect(answer.message).toContain('2 kg higher than the baseline');
        expect(answer.visualisation.rows[1]?.label).toContain('B, 2025-01-01 to 2025-12-31');
    });

    it('does not round a small nonzero change in averages to zero', () => {
        const aggregation = { method: 'average', per: 'submission' } as const;
        const before = dataset([['A', 100], ['A', 100], ['A', 100]], 2024);
        const after = dataset([['A', 101], ['A', 100], ['A', 100]]);
        const answer = render({ name: 'compareWaste', args: {
            baseline: { ...scope, period: baselinePeriod }, comparison: scope, aggregation,
        }, result: compareWasteData(before, after, aggregation) });
        expect(answer.message).toContain('increase of 0.0033 kg');
        expect(answer.calculationDetails[0]?.result).toBeCloseTo(1 / 300, 10);
    });

    it('uses submission units for both the count and the signed change', () => {
        const aggregation = { method: 'count' } as const;
        const before = dataset([['A', 0]], 2024);
        const after = dataset([['A', 0], ['B', 0]]);
        const answer = render({ name: 'compareWaste', args: {
            baseline: { ...scope, period: baselinePeriod }, comparison: scope, aggregation,
        }, result: compareWasteData(before, after, aggregation) });
        expect(answer.message).toContain('increase of 1 submission (100%');
        expect(answer.message).not.toContain('kg');
        expect(answer.visualisation.unit).toBe('submissions');
    });

    it.each([
        [{ method: 'sum' }, 'Total food waste', '1,000.01 kg', 1000.01],
        [{ method: 'average', per: 'month' }, 'Average food waste per month', '500.01 kg across 2 observed months', 500.005],
        [{ method: 'min', per: 'submission' }, 'Minimum food waste per submission', '0 kg', 0],
        [{ method: 'max', per: 'submission' }, 'Maximum food waste per submission', '1,000 kg', 1000],
        [{ method: 'count' }, 'Approved submission count', '3 submissions', 3],
    ] as const)('rounds only the summary text for %j', (aggregation, title, amount, expected) => {
        const data = dataset([['A', 1], ['A', 100000], ['B', 0, '03']]);
        const answer = render({ name: 'getWasteSummary', args: { scope, aggregation }, result: summarizeWaste(data, aggregation) });
        expect(answer.message).toContain(title);
        expect(answer.message).toContain(amount);
        expect(answer.visualisation.rows[0]?.value).toBe(expected);
        expect(answer.calculationDetails[0]?.result).toBe(expected);
    });

    it('preserves ties at the rank limit and warns about excluded groups', () => {
        const data = dataset([['A', 123], ['B', 123], [null, 777], ['C', 100]]);
        const options = { groupBy, limit: 1, sortOrder: 'DESC', aggregation } as const;
        const answer = render({ name: 'rankWaste', args: { scope, ...options }, result: rankWasteData(data, options) });
        expect(answer.message).toContain('A and B tied');
        expect(answer.visualisation.rows.map(row => [row.label, row.value, row.rank])).toEqual([['A', 1.23, 1], ['B', 1.23, 1]]);
        expect(answer.warnings.join(' ')).toMatch(/1 unlabelled submission.*cutoff/);
    });

    it('keeps gaps and partial points out of trend comparisons', () => {
        const data = dataset([['A', 0], ['A', 5, '02'], ['A', 10, '04'], ['A', 15, '05']]);
        const answer = render({ name: 'getWasteTrend', args: { scope, aggregation, interval: 'month' },
            result: wasteTrend(data, 'month', aggregation) });
        expect(answer.message).toContain('2025-01 to 2025-04');
        expect(answer.message).toContain('increase of 0.1 kg');
        expect(answer.visualisation.rows.slice(0, 5)).toMatchObject([
            { value: 0 }, { value: 0.05, absoluteChange: 0.05, percentageChange: null },
            { value: null }, { value: 0.1, absoluteChange: null }, { value: 0.15, partial: true, absoluteChange: null },
        ]);
        expect(answer.warnings.join(' ')).toMatch(/Partial intervals.*zero baseline/);
        expect(answer.calculationDetails.at(-1)?.result).toBeNull();
    });

    it('includes unassigned weight in shares and labels the denominator', () => {
        const data = dataset([['A', 2500], [null, 7500]]);
        const answer = render({ name: 'getWasteDistribution', args: { scope, groupBy }, result: wasteDistribution(data, groupBy) });
        expect(answer.message).toContain('25 kg (25%)');
        expect(answer.visualisation.rows[1]).toEqual({ label: 'Unassigned', value: 75, percentage: 75 });
        expect(answer.calculationDetails[0]).toMatchObject({ inputs: { value: 25, denominator: 100 }, result: 25 });
        expect(answer.warnings.join(' ')).toContain('1 unassigned submission');
    });

    it('distinguishes recorded zero shares from an absent denominator', () => {
        const show = (data: WasteDataset) => render({ name: 'getWasteDistribution', args: { scope, groupBy },
            result: wasteDistribution(data, groupBy) });
        const zero = show(dataset([['A', 0]]));
        expect(zero.visualisation.rows[0]).toEqual({ label: 'A', value: 0, percentage: null });
        expect(zero.warnings.join(' ')).toContain('total was zero');
        const missing = show(dataset([]));
        expect(missing.visualisation).toMatchObject({ type: 'NONE', rows: [] });
        expect(missing.message).toContain('No matching approved data');
    });

    it('distinguishes no threshold matches from no groups to evaluate', () => {
        const options = { applyTo: 'group', groupBy, aggregation, threshold: { operator: 'between', value: 5, upper: 8 } } as const;
        const show = (data: WasteDataset) => render({ name: 'filterWasteByThreshold', args: { scope, options },
            result: filterGroups(data, options) });
        expect(show(dataset([['A', 100]])).message).toMatch(/between 5 kg and 8 kg inclusive.*0 of 1 group/);
        expect(show(dataset([])).result.status).toBe('NO_DATA');
    });

    it('shows signed percentage filters and exclusions for unpaired and zero-baseline groups', () => {
        const options = { applyTo: 'percentageChange', groupBy, baselinePeriod, threshold: { operator: 'lt', value: -10 } } as const;
        const result = filterChanges(dataset([['A', 100], ['B', 0], ['C', 20]], 2024), dataset([['A', 80], ['B', 10]]), options);
        const answer = render({ name: 'filterWasteByThreshold', args: { scope, options }, result });
        expect(answer.message).toContain('below -10%');
        expect(answer.warnings.join(' ')).toMatch(/zero baseline.*only one side/);
        expect(answer.visualisation.rows[0]).toMatchObject({ label: 'A', value: -20, baseline: 1, comparison: 0.8, comparisonUnit: 'kg' });
        expect(answer.calculationDetails[1]?.result).toBe(-20);
    });
});

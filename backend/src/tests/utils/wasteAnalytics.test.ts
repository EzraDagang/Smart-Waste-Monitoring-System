import { describe, expect, it, vi } from 'vitest';
import { assertDisjointMetrics, resolveWasteMetric, wasteMetrics } from '../../utils/wasteMetricRegistry.js';
import { resolveCollectionArea } from '../../utils/collectionAreaResolver.js';
import { resolveReportingPeriod } from '../../utils/reportingPeriodResolver.js';
import type { ReportingPeriod } from '../../utils/reportingPeriodResolver.js';

vi.mock('../../utils/logger.js', () => ({}));

describe('assistant waste metrics', () => {
    it('resolves every label, identifier and alias to its own metric', () => {
        for (const [key, definition] of Object.entries(wasteMetrics)) {
            for (const name of [key, definition.name, ...definition.aliases]) {
                expect(resolveWasteMetric(name)).toBe(key);
            }
            expect(definition.fields).not.toContain('used_cooking_oil');
        }
    });

    it.each([
        ['FOOD_WASTE', 'foodWaste'], ['  WASTE_SENT_TO_LANDFILL ', 'wasteToLandfill'],
        ['aerobic_composting', 'foodWasteOpenAir'], ['textile_waste_recycled_reused', 'textileWaste'],
        ['greenWasteOpenAir', 'greenWaste'],
    ])('maps %s to its dashboard metric', (name, expected) => {
        expect(resolveWasteMetric(name)).toBe(expected);
    });

    it('distinguishes ambiguous totals from unsupported fields', () => {
        expect(() => resolveWasteMetric('total waste')).toThrow(expect.objectContaining({ errorType: 'CLARIFICATION_REQUIRED' }));
        for (const name of ['used_cooking_oil', 'submitted_by', 'unknown', '__proto__']) {
            expect(() => resolveWasteMetric(name)).toThrow(expect.objectContaining({ errorType: 'VALIDATION_ERROR' }));
        }
    });

    it('rejects duplicate and partially overlapping components', () => {
        expect(() => assertDisjointMetrics(['wasteComposted', 'wasteToLandfill'])).not.toThrow();
        expect(() => assertDisjointMetrics(['foodWaste', 'foodWasteOpenAir'])).toThrow(/overlap/);
        expect(() => assertDisjointMetrics(['wasteComposted', 'textileWaste'])).toThrow(/overlap/);
        expect(() => assertDisjointMetrics(['wasteToLandfill', 'dryWaste'])).toThrow(/overlap/);
        expect(() => assertDisjointMetrics(['recyclables', 'recyclables'])).toThrow(/overlap/);
    });
});

describe('approved collection areas', () => {
    const faculty = 'Faculty of Computer Science and Information Technology (FCSIT/FSKTM)';
    const areas = [faculty, 'Faculty of Science', 'UM Arena Complex / Varsity Stadium'];

    it.each([faculty, 'Faculty of Computer Science and Information Technology', ' fcSit ', 'FSKTM'])(
        'resolves %s without changing the stored value', name => {
            expect(resolveCollectionArea(name, areas)).toBe(faculty);
        });

    it('supports alternate place names and rejects partial or ambiguous input', () => {
        expect(resolveCollectionArea('Varsity   Stadium', areas)).toBe(areas[2]);
        expect(() => resolveCollectionArea('Science', areas)).toThrow(/No approved/);
        expect(() => resolveCollectionArea('', areas)).toThrow(/Provide/);
        expect(() => resolveCollectionArea('FSKTM', [...areas, 'Second campus (FSKTM)']))
            .toThrow(expect.objectContaining({ errorType: 'CLARIFICATION_REQUIRED' }));
    });
});

describe('reporting periods', () => {
    const newYear = new Date('2025-12-31T16:00:00.000Z');
    it.each([
        ['thisYear', '2026-01-01', '2026-12-31'],
        ['lastYear', '2025-01-01', '2025-12-31'],
        ['thisMonth', '2026-01-01', '2026-01-31'],
        ['lastMonth', '2025-12-01', '2025-12-31'],
        ['thisQuarter', '2026-01-01', '2026-03-31'],
        ['lastQuarter', '2025-10-01', '2025-12-31'],
        ['yearToDate', '2026-01-01', '2026-01-01'],
        ['pastSixMonths', '2025-07-02', '2026-01-01'],
        ['previousTwelveMonths', '2025-01-01', '2025-12-31'],
    ] as const)('resolves %s at midnight in Malaysia', (period, startDate, endDate) => {
        expect(resolveReportingPeriod({ kind: 'relative', period }, newYear))
            .toEqual({ startDate, endDate, today: '2026-01-01', timeZone: 'Asia/Kuala_Lumpur' });
    });

    it('clamps a rolling cutoff to leap day and distinguishes complete months', () => {
        const now = new Date('2024-08-31T07:00:00Z');
        expect(resolveReportingPeriod({ kind: 'relative', period: 'pastSixMonths' }, now))
            .toMatchObject({ startDate: '2024-03-01', endDate: '2024-08-31' });
        expect(resolveReportingPeriod({ kind: 'relative', period: 'previousTwelveMonths' }, now))
            .toMatchObject({ startDate: '2023-08-01', endDate: '2024-07-31' });
    });

    it('supports inclusive calendar and custom periods', () => {
        expect(resolveReportingPeriod({ kind: 'month', year: 2024, month: 2 }).endDate).toBe('2024-02-29');
        expect(resolveReportingPeriod({ kind: 'quarter', year: 2025, quarter: 4 }))
            .toMatchObject({ startDate: '2025-10-01', endDate: '2025-12-31' });
        expect(resolveReportingPeriod({ kind: 'range', startDate: '2024-02-29', endDate: '2024-02-29' }).endDate)
            .toBe('2024-02-29');
    });

    it.each([
        { kind: 'year', year: 0 }, { kind: 'month', year: 2025, month: 13 },
        { kind: 'quarter', year: 2025, quarter: 1.5 }, { kind: 'relative', period: 'eventually' },
        { kind: 'range', startDate: '2025-02-29', endDate: '2025-03-01' },
        { kind: 'range', startDate: '2025-02-02', endDate: '2025-02-01' },
    ])('rejects invalid periods %j', input => {
        expect(() => resolveReportingPeriod(input as ReportingPeriod)).toThrow(/valid reporting period/);
    });
});

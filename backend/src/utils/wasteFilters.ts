import type { WasteDataset } from '../services/wasteAnalyticsService.js';
import { calculateChange, checkedSum, difference, groupWasteData, requiredDimension } from './analyticalCalculations.js';
import type { Aggregation, Dimension, Grouping } from './analyticalCalculations.js';
import { ApplicationError } from './applicationError.js';
import type { ReportingPeriod } from './reportingPeriodResolver.js';

export type Threshold =
    | { operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq'; value: number }
    | { operator: 'between'; value: number; upper: number };

export type ThresholdOptions =
    | { applyTo: 'submission'; threshold: Threshold }
    | { applyTo: 'group'; groupBy: Grouping; aggregation: Aggregation; threshold: Threshold }
    | { applyTo: 'percentageChange'; groupBy: Dimension; baselinePeriod: ReportingPeriod; threshold: Threshold };

export function validateThreshold(options: ThresholdOptions) {
    const threshold = options?.threshold;
    const percentage = options?.applyTo === 'percentageChange';
    const valid = (n: number) => Number.isFinite(n) && (percentage || n >= 0);
    if (!threshold || !['gt', 'gte', 'lt', 'lte', 'eq', 'between'].includes(threshold.operator) ||
        !valid(threshold.value) || (threshold.operator === 'between' &&
            (!valid(threshold.upper) || threshold.upper < threshold.value))) {
        throw new ApplicationError('VALIDATION_ERROR', 'Invalid threshold or bounds.', 400);
    }
    if (options.applyTo === 'submission') return;
    if (!options.groupBy || (options.applyTo !== 'group' && !percentage)) {
        throw new ApplicationError('VALIDATION_ERROR', 'Specify a threshold scope and grouping.', 400);
    }
    if (percentage) {
        if (!requiredDimension({ method: 'sum' }, options.groupBy) || !options.baselinePeriod) {
            throw new ApplicationError('VALIDATION_ERROR', 'Specify a baseline period and a non-calendar dimension.', 400);
        }
    } else {
        requiredDimension(options.aggregation, options.groupBy);
    }
}

// Compare the exact aggregate ratio to the decimal entered, including fractional means.
function decimalDifference(numerator: bigint, denominator: bigint, value: number) {
    const [coefficient, exponent] = value.toString().split('e');
    const [whole, fraction = ''] = coefficient!.split('.');
    const digits = BigInt(whole! + fraction);
    const power = Number(exponent ?? 0) - fraction.length;
    if (power >= 0) return numerator - digits * 10n ** BigInt(power) * denominator;
    return numerator * 10n ** BigInt(-power) - digits * denominator;
}

function matches(numerator: bigint, denominator: bigint, threshold: Threshold) {
    const delta = decimalDifference(numerator, denominator, threshold.value);
    switch (threshold.operator) {
        case 'gt': return delta > 0n;
        case 'gte': return delta >= 0n;
        case 'lt': return delta < 0n;
        case 'lte': return delta <= 0n;
        case 'eq': return delta === 0n;
        case 'between': return delta >= 0n && decimalDifference(numerator, denominator, threshold.upper) <= 0n;
    }
}

export function filterGroups(data: WasteDataset, options: Extract<ThresholdOptions, { applyTo: 'group' }>) {
    validateThreshold(options);
    const { entries, ...metadata } = groupWasteData(data, options.aggregation, options.groupBy);
    const matched = entries.filter(row => matches(BigInt(row.numerator),
        BigInt(row.denominator) * BigInt(row.scale), options.threshold));
    return {
        ...metadata, applyTo: options.applyTo, threshold: options.threshold, groupCount: entries.length, entries: matched,
        status: entries.length ? 'SUCCESS' as const : 'NO_DATA' as const,
    };
}

export function filterChanges(before: WasteDataset, after: WasteDataset,
    options: Extract<ThresholdOptions, { applyTo: 'percentageChange' }>) {
    validateThreshold(options);
    if (before.period.endDate >= after.period.startDate) {
        throw new ApplicationError('VALIDATION_ERROR', 'The baseline must precede the comparison period.', 400);
    }
    const { entries: previous, ...baseline } = groupWasteData(before, { method: 'sum' }, options.groupBy);
    const { entries: current, ...comparison } = groupWasteData(after, { method: 'sum' }, options.groupBy);
    const byKey = new Map(previous.map(entry => [entry.key, entry]));
    const entries = [];
    let comparableCount = 0;
    let zeroBaselineCount = 0;
    let pairedCount = 0;
    for (const row of current) {
        const prior = byKey.get(row.key);
        if (!prior) continue;
        pairedCount++;
        if (!prior.numerator) {
            zeroBaselineCount++;
            continue;
        }
        comparableCount++;
        if (matches(difference(row, prior) * 100n, BigInt(prior.numerator), options.threshold)) {
            entries.push({ key: row.key, baseline: prior, comparison: row, ...calculateChange(prior, row) });
        }
    }
    return {
        baseline, comparison, applyTo: options.applyTo, groupBy: options.groupBy, threshold: options.threshold,
        entries, comparableCount, zeroBaselineCount, unpairedCount: previous.length + current.length - 2 * pairedCount,
        status: comparableCount ? 'SUCCESS' as const : 'NO_DATA' as const,
    };
}

export function contributions(groups: { key: string | null; hundredths: number }[]) {
    const total = groups.reduce((sum, group) => checkedSum(sum, group.hundredths), 0);
    return {
        denominator: groups.length ? total / 100 : null,
        entries: groups.map(group => ({
            key: group.key, value: group.hundredths / 100,
            percentage: total === 0 ? null : Number(BigInt(group.hundredths) * 100n) / total,
        })),
    };
}

export function wasteDistribution(data: WasteDataset, groupBy: Grouping) {
    const { entries, ...metadata } = groupWasteData(data, { method: 'sum' }, groupBy);
    const groups: { key: string | null; hundredths: number }[] =
        entries.map(row => ({ key: row.key, hundredths: row.numerator }));
    // Retain unassigned weight in the overall denominator, with a separate null group.
    if (metadata.coverage.excludedUnlabelledRecords) {
        const unassigned = data.observations.filter(row => !row.group?.trim());
        groups.push({ key: null, hundredths: unassigned.reduce((sum, row) => checkedSum(sum, row.sumHundredths), 0) });
    }
    const { excludedUnlabelledRecords, ...coverage } = metadata.coverage;
    return {
        ...metadata, coverage: { ...coverage, unassignedRecords: excludedUnlabelledRecords,
            observedMonths: [...new Set(data.observations.map(row => row.date.slice(0, 7)))].sort() },
        recordCount: data.recordCount, ...contributions(groups),
        status: groups.length ? 'SUCCESS' as const : 'NO_DATA' as const,
    };
}

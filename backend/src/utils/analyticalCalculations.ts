import type { WasteDataset } from '../services/wasteAnalyticsService.js';
import { ApplicationError } from './applicationError.js';
import { assertDisjointMetrics } from './wasteMetricRegistry.js';

type Observation = WasteDataset['observations'][number];
export type Dimension = NonNullable<WasteDataset['groupBy']>;
type CalendarUnit = 'day' | 'month' | 'quarter' | 'year';
export type Grouping = CalendarUnit | Dimension;

export type Aggregation =
    | { method: 'sum' | 'count' }
    | { method: 'average' | 'min' | 'max'; per: 'submission' | Grouping };

export interface RankingOptions {
    aggregation: Aggregation;
    groupBy: Grouping;
    sortOrder: 'ASC' | 'DESC';
    limit: number;
}

const calendarUnits: CalendarUnit[] = ['day', 'month', 'quarter', 'year'];
const dimensions: Dimension[] = ['collectionArea', 'dataResource', 'disposalMethod'];

function invalid(message: string): never {
    throw new ApplicationError('VALIDATION_ERROR', message, 400);
}

function isDimension(group: string): group is Dimension {
    return dimensions.some(dimension => dimension === group);
}

function validGroup(group: Grouping) {
    return isDimension(group) || calendarUnits.includes(group);
}

// Daily observations can be split by one additional database dimension.
export function requiredDimension(aggregation: Aggregation, grouping?: RankingOptions | Grouping): Dimension | undefined {
    switch (aggregation?.method) {
        case 'sum':
        case 'count':
            if ('per' in aggregation) return invalid('Sum and submission count do not take an averaging unit.');
            break;
        case 'average':
        case 'min':
        case 'max':
            if (!aggregation.per) {
                throw new ApplicationError('CLARIFICATION_REQUIRED', 'Specify the unit for this aggregation.', 400);
            }
            if (aggregation.per !== 'submission' && !validGroup(aggregation.per)) {
                return invalid('Unsupported aggregation unit.');
            }
            break;
        default: return invalid('Unsupported aggregation.');
    }
    const per = 'per' in aggregation ? aggregation.per : 'submission';
    if (grouping !== undefined) {
        const groupBy = typeof grouping === 'string' ? grouping : grouping.groupBy;
        if (!validGroup(groupBy)) return invalid('Unsupported grouping.');
        if (typeof grouping !== 'string' && (!['ASC', 'DESC'].includes(grouping.sortOrder) ||
            !Number.isSafeInteger(grouping.limit) || grouping.limit < 1 || grouping.limit > 100)) {
            return invalid('Specify a ranking dimension, direction and limit from 1 to 100.');
        }
        if (isDimension(per) && isDimension(groupBy)) {
            return invalid('Choose a single collection, source or disposal dimension.');
        }
        if (per !== 'submission' && !isDimension(per) && !isDimension(groupBy) &&
            calendarUnits.indexOf(per) >= calendarUnits.indexOf(groupBy)) {
            return invalid('Use a smaller time unit within each period.');
        }
        if (isDimension(groupBy)) return groupBy;
    }
    return isDimension(per) ? per : undefined;
}

export function groupKey(row: Pick<Observation, 'date' | 'group'>, by: Grouping) {
    switch (by) {
        case 'day': return row.date;
        case 'month': return row.date.slice(0, 7);
        case 'quarter': return row.date.slice(0, 4) + '-Q' + Math.ceil(Number(row.date.slice(5, 7)) / 3);
        case 'year': return row.date.slice(0, 4);
        default: return row.group;
    }
}

export function checkedSum(left: number, right: number) {
    const total = left + right;
    if (!Number.isSafeInteger(total) || total < 0) {
        throw new ApplicationError('INVALID_ANALYTICS_DATA', 'Aggregate exceeds the supported range.', 422);
    }
    return total;
}

function aggregate(rows: Observation[], aggregation: Aggregation) {
    const per = 'per' in aggregation ? aggregation.per : 'submission';
    const totals = new Map<string, number>();
    let recordCount = 0;
    let sum = 0;
    let minimum = Infinity;
    let maximum = 0;
    for (const row of rows) {
        recordCount = checkedSum(recordCount, row.recordCount);
        sum = checkedSum(sum, row.sumHundredths);
        if (per === 'submission') {
            minimum = Math.min(minimum, row.minHundredths);
            maximum = Math.max(maximum, row.maxHundredths);
        } else {
            const key = groupKey(row, per)!;
            totals.set(key, checkedSum(totals.get(key) ?? 0, row.sumHundredths));
        }
    }
    for (const weight of totals.values()) {
        minimum = Math.min(minimum, weight);
        maximum = Math.max(maximum, weight);
    }

    const sampleCount = per === 'submission' ? recordCount : totals.size;
    const values = { sum, average: sum, min: minimum, max: maximum, count: recordCount };
    const numerator = values[aggregation.method];
    const denominator = aggregation.method === 'average' ? sampleCount : 1;
    const scale = aggregation.method === 'count' ? 1 : 100;
    return { numerator, denominator, scale, value: numerator / denominator / scale, recordCount, sampleCount };
}

export type Measure = ReturnType<typeof aggregate>;

// Cross-multiply before conversion to floating point so close averages and exact ties compare correctly.
export function difference(left: Measure, right: Measure) {
    return BigInt(left.numerator) * BigInt(right.denominator) - BigInt(right.numerator) * BigInt(left.denominator);
}

export function calculateChange(baseline: Measure, comparison: Measure) {
    if (baseline.scale !== comparison.scale) return invalid('Comparison units must match.');
    const delta = difference(comparison, baseline);
    const divisor = BigInt(baseline.denominator) * BigInt(comparison.denominator);
    const percentageBase = BigInt(baseline.numerator) * BigInt(comparison.denominator);
    return {
        absoluteChange: Number(delta) / Number(divisor) / baseline.scale,
        percentageChange: percentageBase === 0n ? null : Number(delta * 100n) / Number(percentageBase),
        direction: delta > 0n ? 'INCREASE' : delta < 0n ? 'DECREASE' : 'UNCHANGED',
    } as const;
}

function prepare(data: WasteDataset, aggregation: Aggregation, grouping?: RankingOptions | Grouping) {
    const dimension = requiredDimension(aggregation, grouping);
    if (dimension && dimension !== data.groupBy) return invalid('Missing required grouping in the dataset.');
    const rows = dimension ? data.observations.filter(row => row.group?.trim()) : data.observations;
    const recordCount = rows.reduce((sum, row) => checkedSum(sum, row.recordCount), 0);
    const months = new Set(rows.map(row => row.date.slice(0, 7)));
    const { startDate, endDate, today } = data.period;
    const monthIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
    const metadata = {
        metric: data.metric, period: data.period, filters: data.filters, aggregation,
        unit: aggregation.method === 'count' ? 'submissions' as const : data.unit,
        recordCount, submissionStatus: data.submissionStatus, fetchedAt: data.fetchedAt,
        coverage: {
            observedMonths: [...months].sort(), requestedMonthCount: monthIndex(endDate) - monthIndex(startDate) + 1,
            includesFutureDates: endDate > today, excludedUnlabelledRecords: data.recordCount - recordCount,
        },
    };
    return { rows, metadata };
}

export function summarizeWaste(data: WasteDataset, aggregation: Aggregation) {
    const { rows, metadata } = prepare(data, aggregation);
    if (!rows.length) return { ...metadata, status: 'NO_DATA', result: null } as const;
    return { ...metadata, status: 'SUCCESS', result: aggregate(rows, aggregation) } as const;
}

type ComparisonScope = Pick<WasteDataset, 'period' | 'metric' | 'filters'>;

export function comparisonDimension(baseline: ComparisonScope, comparison: ComparisonScope, aggregation: Aggregation) {
    const differentPeriods = baseline.period.startDate !== comparison.period.startDate ||
        baseline.period.endDate !== comparison.period.endDate;
    const differentAreas = baseline.filters.collectionArea !== comparison.filters.collectionArea;
    const differentMetrics = baseline.metric !== comparison.metric;
    if (baseline.filters.dataResource !== comparison.filters.dataResource ||
        baseline.filters.disposalMethod !== comparison.filters.disposalMethod ||
        [differentPeriods, differentAreas, differentMetrics].filter(Boolean).length !== 1) {
        return invalid('Compare two distinct periods, collection areas or metrics with other filters held constant.');
    }
    if (differentAreas) {
        if (!baseline.filters.collectionArea || !comparison.filters.collectionArea) {
            return invalid('Provide both collection areas.');
        }
        return 'collectionArea';
    }
    if (differentMetrics) {
        if (aggregation.method === 'count') return invalid('Submission counts apply across all waste streams.');
        assertDisjointMetrics([baseline.metric, comparison.metric]);
        return 'metric';
    }
    return 'period';
}

export function compareWasteData(first: WasteDataset, second: WasteDataset, aggregation: Aggregation) {
    const dimension = comparisonDimension(first, second, aggregation);
    const baseline = summarizeWaste(first, aggregation);
    const comparison = summarizeWaste(second, aggregation);
    const details = { dimension, baseline, comparison, unit: baseline.unit, percentageDenominator: 'baseline' } as const;
    if (!baseline.result || !comparison.result) return { ...details, status: 'NO_DATA', change: null } as const;
    return {
        ...details, status: 'SUCCESS',
        change: calculateChange(baseline.result, comparison.result),
    } as const;
}

export function groupWasteData(data: WasteDataset, aggregation: Aggregation, grouping: Grouping | RankingOptions) {
    const groupBy = typeof grouping === 'string' ? grouping : grouping.groupBy;
    const { rows, metadata } = prepare(data, aggregation, grouping);
    const groups = new Map<string, Observation[]>();
    for (const row of rows) {
        const key = groupKey(row, groupBy)!;
        const group = groups.get(key);
        if (group) group.push(row);
        else groups.set(key, [row]);
    }
    const entries = Array.from(groups, ([key, observations]) => ({ key, ...aggregate(observations, aggregation) }));
    return { ...metadata, groupBy, entries };
}

export function rankWasteData(data: WasteDataset, options: RankingOptions) {
    const { limit, sortOrder } = options;
    const { entries: sorted, ...metadata } = groupWasteData(data, options.aggregation, options);
    sorted.sort((left, right) => {
        const delta = difference(left, right);
        if (delta === 0n) return left.key < right.key ? -1 : 1;
        const order = delta < 0n ? -1 : 1;
        return sortOrder === 'ASC' ? order : -order;
    });

    // Competition ranking (1, 1, 3). Include every tie at the cutoff in stable key order.
    const entries = [];
    let rank = 0;
    for (const [index, item] of sorted.entries()) {
        if (!index || difference(item, sorted[index - 1]!) !== 0n) rank = index + 1;
        if (rank > limit) break;
        entries.push({ rank, ...item });
    }
    return {
        ...metadata, limit, sortOrder, tieRule: 'competition' as const,
        status: entries.length ? 'SUCCESS' as const : 'NO_DATA' as const, groupCount: sorted.length, entries,
    };
}

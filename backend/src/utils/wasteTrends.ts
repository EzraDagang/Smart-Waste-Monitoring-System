import type { WasteDataset } from '../services/wasteAnalyticsService.js';
import { calculateChange, difference, groupKey, groupWasteData } from './analyticalCalculations.js';
import type { Aggregation, Measure } from './analyticalCalculations.js';
import { ApplicationError } from './applicationError.js';

export type TrendInterval = 'month' | 'quarter' | 'year';

export function validateInterval(interval: TrendInterval) {
    if (!['month', 'quarter', 'year'].includes(interval)) {
        throw new ApplicationError('VALIDATION_ERROR', 'Choose a monthly, quarterly or yearly interval.', 400);
    }
}

function calendarPeriods(period: WasteDataset['period'], interval: TrendInterval) {
    const step = { month: 1, quarter: 3, year: 12 }[interval];
    const cursor = new Date(period.startDate);
    cursor.setUTCMonth(Math.floor(cursor.getUTCMonth() / step) * step, 1);
    const periods = [];
    const lastDate = Date.parse(period.endDate);
    while (cursor.getTime() <= lastDate) {
        if (periods.length >= 1200) {
            throw new ApplicationError('VALIDATION_ERROR', 'Choose at most 1,200 trend intervals.', 400);
        }
        const start = cursor.toISOString().slice(0, 10);
        cursor.setUTCMonth(cursor.getUTCMonth() + step);
        const end = new Date(cursor.getTime() - 86400000).toISOString().slice(0, 10);
        periods.push({
            key: groupKey({ date: start, group: null }, interval)!,
            startDate: start < period.startDate ? period.startDate : start,
            endDate: end > period.endDate ? period.endDate : end,
            partial: start < period.startDate || end > period.endDate || end >= period.today,
        });
    }
    return periods;
}

export function wasteTrend(data: WasteDataset, interval: TrendInterval, aggregation: Aggregation) {
    validateInterval(interval);
    const { entries, ...metadata } = groupWasteData(data, aggregation, interval);
    const observations = new Map(entries.map(entry => [entry.key, entry]));
    let previous: Measure | undefined;
    const points = calendarPeriods(data.period, interval).map(period => {
        const result = observations.get(period.key);
        const comparable = period.partial ? undefined : result;
        const change = previous && comparable ? calculateChange(previous, comparable) : null;
        previous = comparable;
        return { ...period, result: result ?? null, change };
    });
    const comparable = points.flatMap(point => point.result && !point.partial ? [point.result] : []);
    const first = comparable[0];
    const last = comparable.at(-1);
    const overall = first && last && first !== last
        ? { baseline: first.key, comparison: last.key, ...calculateChange(first, last) } : null;

    // Only elapsed, full calendar intervals with observations can be compared.
    function extremes(order: 1 | -1) {
        if (!first) return [];
        const best = comparable.reduce((best, entry) => difference(entry, best) * BigInt(order) > 0n ? entry : best);
        return comparable.filter(entry => difference(entry, best) === 0n).map(entry => entry.key);
    }
    return {
        ...metadata, interval, points, overall, highest: extremes(1), lowest: extremes(-1),
        status: entries.length ? 'SUCCESS' as const : 'NO_DATA' as const,
    };
}

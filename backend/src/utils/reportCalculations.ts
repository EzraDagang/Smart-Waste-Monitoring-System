import {categories, metrics, totalKeys} from '../config/reportPlaceholderCatalog.js';
import type {Month, ReportRecord, Weights} from '../types/report.js';
import {ApplicationError} from './applicationError.js';
import {weightToHundredths} from './wasteWeights.js';

function empty(): Weights {
    return {recyclables: 0, textile_waste: 0, green_waste: 0, food_waste_anaerobic: 0, food_waste_open_air: 0, total: 0};
}

function add(target: Weights, values: Weights) {
    for (const key of totalKeys) target[key] += values[key];
    if (!Number.isSafeInteger(target.total))
        throw new ApplicationError('INVALID_REPORT_DATA', 'Report weight exceeds the supported range.', 422);
}

export function normalizeReportRecords(records: ReportRecord[]) {
    return records.map(record => {
        const date = new Date(record.date);
        if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== record.date)
            throw new ApplicationError('INVALID_REPORT_DATA', 'An approved record has an invalid date.', 422);
        const values = empty();
        for (const key of categories) {
            values[key] = weightToHundredths(record[metrics[key].column]);
            values.total += values[key];
        }
        return {index: date.getUTCMonth(), values};
    });
}

export function aggregateMonthlyMetrics(records: ReturnType<typeof normalizeReportRecords>) {
    const months = ['January','February','March','April','May','June','July','August','September','October','November','December']
        .map(month => ({month, ...empty()}));
    for (const {index, values} of records) add(months[index]!, values);
    return months;
}

export function calculateReportTotals(months: Month[]) {
    const totals = empty();
    for (const month of months) add(totals, month);
    return totals;
}

export function formatReportValue(hundredths: number) {
    return Math.floor(hundredths / 100).toLocaleString('en-US') + '.' + String(hundredths % 100).padStart(2, '0');
}

export function buildReportTableRows(months: Month[]) {
    return months.map(values => {
        const row = {month: values.month} as Record<keyof Month, string>;
        for (const key of totalKeys) row[key] = formatReportValue(values[key]);
        return row;
    });
}

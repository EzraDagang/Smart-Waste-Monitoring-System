import { ApplicationError } from './applicationError.js';

export const reportingTimeZone = 'Asia/Kuala_Lumpur';
const reportingCalendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: reportingTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
});

export type ReportingPeriod =
    | { kind: 'year'; year: number }
    | { kind: 'month'; year: number; month: number }
    | { kind: 'quarter'; year: number; quarter: number }
    | { kind: 'range'; startDate: string; endDate: string }
    | { kind: 'relative'; period: 'thisYear' | 'lastYear' | 'thisMonth' | 'lastMonth' | 'thisQuarter' |
        'lastQuarter' | 'yearToDate' | 'pastSixMonths' | 'previousTwelveMonths' };

function invalidPeriod(): never {
    throw new ApplicationError('VALIDATION_ERROR', 'Enter a valid reporting period.', 400);
}

function validDate(value: string) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Use UTC calendar arithmetic on date-only values after resolving the reporting day.
function calendarDate(year: number, month: number, day: number) {
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    return date.toISOString().slice(0, 10);
}

function calendarRange(year: number, month: number, months: number) {
    return { startDate: calendarDate(year, month, 1), endDate: calendarDate(year, month + months, 0) };
}

function relativeRange(period: Extract<ReportingPeriod, { kind: 'relative' }>['period'], today: string) {
    const date = new Date(today);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    const quarterStart = month - (month - 1) % 3;
    switch (period) {
        case 'thisYear': return calendarRange(year, 1, 12);
        case 'lastYear': return calendarRange(year - 1, 1, 12);
        case 'thisMonth': return calendarRange(year, month, 1);
        case 'lastMonth': return calendarRange(year, month - 1, 1);
        case 'thisQuarter': return calendarRange(year, quarterStart, 3);
        case 'lastQuarter': return calendarRange(year, quarterStart - 3, 3);
        case 'yearToDate': return { startDate: calendarDate(year, 1, 1), endDate: today };
        case 'previousTwelveMonths': return calendarRange(year, month - 12, 12);
        case 'pastSixMonths': {
            // Rolling interval (six months ago, today], clamped at the earlier month's end.
            const lastDay = new Date(calendarDate(year, month - 5, 0)).getUTCDate();
            const cutoffDay = Math.min(date.getUTCDate(), lastDay);
            return { startDate: calendarDate(year, month - 6, cutoffDay + 1), endDate: today };
        }
        default: return invalidPeriod();
    }
}

function dateRange(input: ReportingPeriod, today: string) {
    if (!input) return invalidPeriod();
    if (input.kind === 'range') return { startDate: input.startDate, endDate: input.endDate };
    if (input.kind === 'relative') return relativeRange(input.period, today);
    if (!Number.isInteger(input.year) || input.year < 1 || input.year > 9999) return invalidPeriod();
    switch (input.kind) {
        case 'year': return calendarRange(input.year, 1, 12);
        case 'month':
            if (!Number.isInteger(input.month) || input.month < 1 || input.month > 12) return invalidPeriod();
            return calendarRange(input.year, input.month, 1);
        case 'quarter':
            if (!Number.isInteger(input.quarter) || input.quarter < 1 || input.quarter > 4) return invalidPeriod();
            return calendarRange(input.year, input.quarter * 3 - 2, 3);
        default: return invalidPeriod();
    }
}

export function reportingDate(now = new Date()) {
    return reportingCalendar.format(now);
}

export function resolveReportingPeriod(input: ReportingPeriod, now = new Date()) {
    const today = reportingDate(now);
    const { startDate, endDate } = dateRange(input, today);
    if (!validDate(startDate) || !validDate(endDate) || endDate < startDate) return invalidPeriod();
    return { startDate, endDate, today, timeZone: reportingTimeZone };
}

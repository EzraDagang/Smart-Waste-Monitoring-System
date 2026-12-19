import {and, desc, eq, gte, gt, lt, sql} from 'drizzle-orm';
import {db} from '../config/databaseConnection.js';
import {currentReportYear, reportConfig} from '../config/reportConfig.js';
import {wasteSubmissions as w} from '../db/schema.js';
import type {ReportDataset, ReportFilters, ReportRecord} from '../types/report.js';
import {ApplicationError} from '../utils/applicationError.js';
import {aggregateMonthlyMetrics, buildReportTableRows, calculateReportTotals, normalizeReportRecords} from '../utils/reportCalculations.js';

export async function listReportYears(): Promise<number[]> {
    const year = sql<number>`extract(year from ${w.date})::integer`;
    const rows = await db.selectDistinct({year}).from(w)
        .where(and(eq(w.status, 'Approved'), gte(w.date, reportConfig.minYear + '-01-01'),
            lt(w.date, (currentReportYear() + 1) + '-01-01')))
        .orderBy(desc(year));
    return rows.map(row => row.year);
}

export async function fetchApprovedReportRecords({year}: ReportFilters) {
    return db.transaction(async tx => {
        await tx.execute(sql.raw("SET LOCAL statement_timeout = '15s'"));
        const records: ReportRecord[] = [];
        let cursor: string | undefined;
        for (;;) {
            const page = await tx.select({
                id: w.id, date: w.date, wasteSeparatedCollected: w.wasteSeparatedCollected,
                textileWasteRecycledReused: w.textileWasteRecycledReused,
                greenWasteCompostOpenAir: w.greenWasteCompostOpenAir,
                foodWasteAnaerobicDigestion: w.foodWasteAnaerobicDigestion,
                foodWasteCompostOpenAir: w.foodWasteCompostOpenAir,
            }).from(w).where(and(eq(w.status, 'Approved'), gte(w.date, year + '-01-01'),
                lt(w.date, (year + 1) + '-01-01'), cursor ? gt(w.id, cursor) : undefined))
                .orderBy(w.id).limit(reportConfig.pageSize);
            records.push(...page);
            if (records.length > reportConfig.maxRows)
                throw new ApplicationError('REPORT_ROW_LIMIT', 'Too many approved submissions for one report.', 422);
            if (page.length < reportConfig.pageSize) return records;
            cursor = page.at(-1)!.id;
        }
    }, {isolationLevel: 'repeatable read', accessMode: 'read only'});
}

export async function buildReportDataset(filters: ReportFilters): Promise<ReportDataset> {
    const records = await fetchApprovedReportRecords(filters);
    const months = aggregateMonthlyMetrics(normalizeReportRecords(records));
    return {...filters, months, totals: calculateReportTotals(months), rows: buildReportTableRows(months),
        count: records.length, fetchedAt: new Date().toISOString()};
}

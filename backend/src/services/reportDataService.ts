import * as wasteSubmissionsRepository from '../repositories/wasteSubmissionsRepository.js';
import {currentReportYear, reportConfig} from '../config/reportConfig.js';
import type {ReportDataset, ReportFilters, ReportRecord} from '../types/report.js';
import {ApplicationError} from '../utils/applicationError.js';
import {aggregateMonthlyMetrics, buildReportTableRows, calculateReportTotals, normalizeReportRecords} from '../utils/reportCalculations.js';

export async function listReportYears(): Promise<number[]> {
    return wasteSubmissionsRepository.listReportYears(reportConfig.minYear, currentReportYear());
}

export async function fetchApprovedReportRecords({year}: ReportFilters) {
    return wasteSubmissionsRepository.withReportSnapshot(async tx => {
        const records: ReportRecord[] = [];
        let cursor: string | undefined;
        for (;;) {
            const page = await wasteSubmissionsRepository.getReportPage(tx, year, reportConfig.pageSize, cursor);
            records.push(...page);
            if (records.length > reportConfig.maxRows)
                throw new ApplicationError('REPORT_ROW_LIMIT', 'Too many approved submissions for one report.', 422);
            if (page.length < reportConfig.pageSize) return records;
            cursor = page.at(-1)!.id;
        }
    });
}

export async function buildReportDataset(filters: ReportFilters): Promise<ReportDataset> {
    const records = await fetchApprovedReportRecords(filters);
    const months = aggregateMonthlyMetrics(normalizeReportRecords(records));
    return {...filters, months, totals: calculateReportTotals(months), rows: buildReportTableRows(months),
        count: records.length, fetchedAt: new Date().toISOString()};
}

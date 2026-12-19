const MiB = 1024 * 1024;
export const reportConfig = {
    name: 'Annual Report', bucket: 'report-templates',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    contract: 1, generator: 'annual-1/docx-9.9.0',
    uploadBytes: 10 * MiB, outputBytes: 20 * MiB, expandedBytes: 64 * MiB,
    entryBytes: 16 * MiB, entries: 512, ratio: 200, xmlDepth: 128,
    maxRows: 100_000, pageSize: 1000, deadlineMs: 60_000, heapMb: 384,
    requestsPerMinute: 6, maxJobs: 2, minYear: 2000,
    chartWidth: 1440, chartHeight: 720, displayWidth: 560, pngBytes: 2 * MiB,
} as const;
export function currentReportYear() {
    return Number(new Intl.DateTimeFormat('en', {timeZone: 'Asia/Kuala_Lumpur', year: 'numeric'}).format());
}

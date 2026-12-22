import { and, eq, gte, isNotNull, lte, sql } from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { dataResourceEnum, mainDisposalMethodEnum, wasteSubmissions as submissions } from '../db/schema.js';
import { ApplicationError } from '../utils/applicationError.js';
import { resolveCollectionArea } from '../utils/collectionAreaResolver.js';
import { resolveReportingPeriod } from '../utils/reportingPeriodResolver.js';
import type { ReportingPeriod } from '../utils/reportingPeriodResolver.js';
import { resolveWasteMetric, wasteMetrics } from '../utils/wasteMetricRegistry.js';
import type { WasteStream } from '../utils/wasteMetricRegistry.js';

const streamColumns = {
    wet_waste_mix: submissions.wetWasteMix,
    dry_waste_landscape: submissions.dryWasteLandscape,
    food_waste_compost_open_air: submissions.foodWasteCompostOpenAir,
    food_waste_anaerobic_digestion: submissions.foodWasteAnaerobicDigestion,
    green_waste_compost_open_air: submissions.greenWasteCompostOpenAir,
    textile_waste_recycled_reused: submissions.textileWasteRecycledReused,
    waste_separated_collected: submissions.wasteSeparatedCollected,
} satisfies Record<WasteStream, unknown>;

const dimensions = {
    collectionArea: submissions.mainCollectionArea,
    dataResource: submissions.dataResource,
    disposalMethod: submissions.mainDisposalMethod,
};

export interface WasteDataQuery {
    metric: string;
    period: ReportingPeriod;
    /** PTj names and location aliases both resolve to main_collection_area. */
    collectionArea?: string;
    dataResource?: typeof dataResourceEnum.enumValues[number];
    disposalMethod?: typeof mainDisposalMethodEnum.enumValues[number];
    groupBy?: keyof typeof dimensions;
}

type StaffSession = Pick<Express.Request, 'user' | 'userRole'>;

const queryKeys = new Set(['metric', 'period', 'collectionArea', 'dataResource', 'disposalMethod', 'groupBy']);

function validateFilters(query: WasteDataQuery) {
    if (!query || Object.keys(query).some(key => !queryKeys.has(key)) ||
        (query.groupBy !== undefined && (typeof query.groupBy !== 'string' || !Object.hasOwn(dimensions, query.groupBy))) ||
        (query.dataResource !== undefined && !dataResourceEnum.enumValues.includes(query.dataResource)) ||
        (query.disposalMethod !== undefined && !mainDisposalMethodEnum.enumValues.includes(query.disposalMethod)) ||
        (query.collectionArea !== undefined && (typeof query.collectionArea !== 'string' || !query.collectionArea.trim()))) {
        throw new ApplicationError('VALIDATION_ERROR', 'Invalid waste data filters.', 400);
    }
}

function checkedInteger(value: string) {
    const number = Number(value);
    if (typeof value !== 'string' || !/^\d+(?:\.0+)?$/.test(value) || !Number.isSafeInteger(number)) {
        throw new ApplicationError('INVALID_ANALYTICS_DATA', 'Invalid or out-of-range waste data.', 422);
    }
    return number;
}

// Pass the session populated by isStaff separately from the analytical arguments.
export async function fetchApprovedWasteData(session: StaffSession, query: WasteDataQuery) {
    if (!session?.user?.id || (session.userRole !== 'admin' && session.userRole !== 'super_admin')) {
        throw new ApplicationError('FORBIDDEN', 'Staff access required.', 403);
    }
    validateFilters(query);
    const metric = resolveWasteMetric(query.metric);
    const period = resolveReportingPeriod(query.period);
    const columns = wasteMetrics[metric].fields.map(key => streamColumns[key]);
    const weight = sql`(${sql.join(columns, sql` + `)}) * 100`;
    const invalid = sql.join(columns.map(column => sql`${column} is null or ${column} < 0`), sql` or `);
    const approved = eq(submissions.status, 'Approved');

    return db.transaction(async tx => {
        await tx.execute(sql`SET LOCAL statement_timeout = '15s'`);
        let collectionArea: string | undefined;
        if (query.collectionArea !== undefined) {
            // Resolve across reporting periods so a known area with no rows in this period stays distinguishable.
            const areas = await tx.selectDistinct({ area: submissions.mainCollectionArea }).from(submissions)
                .where(and(approved, isNotNull(submissions.mainCollectionArea))).orderBy(submissions.mainCollectionArea);
            collectionArea = resolveCollectionArea(query.collectionArea, areas.map(row => row.area!));
        }

        const group = query.groupBy ? dimensions[query.groupBy] : undefined;
        const grouping = group ? [submissions.date, group] : [submissions.date];
        const rows = await tx.select({
            date: submissions.date,
            group: group ?? sql<null>`null`,
            count: sql<string>`count(*)::text`,
            sum: sql<string>`sum(${weight})::text`,
            min: sql<string>`min(${weight})::text`,
            max: sql<string>`max(${weight})::text`,
            invalid: sql<boolean>`bool_or(${invalid})`,
        }).from(submissions).where(and(
            approved, gte(submissions.date, period.startDate), lte(submissions.date, period.endDate),
            collectionArea ? eq(submissions.mainCollectionArea, collectionArea) : undefined,
            query.dataResource ? eq(submissions.dataResource, query.dataResource) : undefined,
            query.disposalMethod ? eq(submissions.mainDisposalMethod, query.disposalMethod) : undefined,
        )).groupBy(...grouping).orderBy(...grouping);

        // Only observed days are returned. Min and max are per submission, including for derived metrics.
        const observations = rows.map(row => {
            if (row.invalid) {
                throw new ApplicationError('INVALID_ANALYTICS_DATA', 'Missing or negative weight in approved data.', 422);
            }
            return {
                date: row.date, group: row.group, recordCount: checkedInteger(row.count),
                sumHundredths: checkedInteger(row.sum), minHundredths: checkedInteger(row.min),
                maxHundredths: checkedInteger(row.max),
            };
        });
        return {
            metric, unit: wasteMetrics[metric].unit, period, groupBy: query.groupBy,
            filters: { collectionArea, dataResource: query.dataResource, disposalMethod: query.disposalMethod },
            submissionStatus: 'Approved' as const, fetchedAt: new Date().toISOString(),
            recordCount: observations.reduce((count, row) => count + row.recordCount, 0),
            observations,
        };
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

export type WasteDataset = Awaited<ReturnType<typeof fetchApprovedWasteData>>;

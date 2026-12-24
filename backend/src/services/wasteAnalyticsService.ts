import { and, eq, gte, isNotNull, lte, sql } from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { collectionPoint, dataResourceEnum, kpiTarget, mainDisposalMethodEnum, wasteColumns, wasteSubmissions as submissions } from '../db/schema.js';
import { loadKpiHistory } from './kpiService.js';
import { ApplicationError } from '../utils/applicationError.js';
import { resolveCollectionArea } from '../utils/collectionAreaResolver.js';
import { resolveReportingPeriod } from '../utils/reportingPeriodResolver.js';
import type { ReportingPeriod } from '../utils/reportingPeriodResolver.js';
import { assertDisjointMetrics, resolveWasteMetric, wasteMetrics } from '../utils/wasteMetricRegistry.js';
import type { WasteMetric, WasteStream } from '../utils/wasteMetricRegistry.js';
import { compareWasteData, rankWasteData, requiredDimension, summarizeWaste } from '../utils/analyticalCalculations.js';
import type { Aggregation, Grouping, RankingOptions } from '../utils/analyticalCalculations.js';
import { validateInterval, wasteTrend } from '../utils/wasteTrends.js';
import type { TrendInterval } from '../utils/wasteTrends.js';
import { contributions, filterChanges, filterGroups, validateThreshold, wasteDistribution } from '../utils/wasteFilters.js';
import type { Threshold, ThresholdOptions } from '../utils/wasteFilters.js';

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

export type StaffSession = Pick<Express.Request, 'user' | 'userRole'>;

const queryKeys = new Set(['metric', 'period', 'collectionArea', 'dataResource', 'disposalMethod', 'groupBy']);

function validateFilters(query: Omit<WasteDataQuery, 'metric'>) {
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

type ReadTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type AnalysisScope = Omit<WasteDataQuery, 'groupBy'>;

export function requireStaff(session: StaffSession) {
    if (!session?.user?.id || (session.userRole !== 'admin' && session.userRole !== 'super_admin')) {
        throw new ApplicationError('FORBIDDEN', 'Staff access required.', 403);
    }
}

function metricExpression(metric: WasteMetric) {
    const columns = wasteMetrics[metric].fields.map(key => streamColumns[key]);
    const weight = sql`(${sql.join(columns, sql` + `)}) * 100`;
    const invalid = sql.join(columns.map(column => sql`${column} is null or ${column} < 0`), sql` or `);
    return { weight, invalid };
}

function prepareScope(session: StaffSession, query: Omit<WasteDataQuery, 'metric'>, now: Date) {
    requireStaff(session);
    validateFilters(query);
    const period = resolveReportingPeriod(query.period, now);
    const approved = eq(submissions.status, 'Approved');
    return async (tx: ReadTransaction) => {
        let collectionArea: string | undefined;
        if (query.collectionArea !== undefined) {
            // Resolve across reporting periods so a known area with no rows in this period stays distinguishable.
            const areas = await tx.selectDistinct({ area: submissions.mainCollectionArea }).from(submissions)
                .where(and(approved, isNotNull(submissions.mainCollectionArea))).orderBy(submissions.mainCollectionArea);
            collectionArea = resolveCollectionArea(query.collectionArea, areas.map(row => row.area!));
        }

        const predicate = and(
            approved, gte(submissions.date, period.startDate), lte(submissions.date, period.endDate),
            collectionArea ? eq(submissions.mainCollectionArea, collectionArea) : undefined,
            query.dataResource ? eq(submissions.dataResource, query.dataResource) : undefined,
            query.disposalMethod ? eq(submissions.mainDisposalMethod, query.disposalMethod) : undefined,
        );
        const filters = { collectionArea, dataResource: query.dataResource, disposalMethod: query.disposalMethod };
        return { predicate, filters, period, submissionStatus: 'Approved' as const };
    };
}

// Prepare both sides of a comparison before opening a shared, read-only snapshot.
function prepareQuery(session: StaffSession, query: WasteDataQuery, now: Date) {
    const resolveScope = prepareScope(session, query, now);
    const metric = resolveWasteMetric(query.metric);
    const { weight, invalid } = metricExpression(metric);
    return async (tx: ReadTransaction) => {
        const { predicate, ...scope } = await resolveScope(tx);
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
        }).from(submissions).where(predicate).groupBy(...grouping).orderBy(...grouping);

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
            ...scope, metric, unit: wasteMetrics[metric].unit, groupBy: query.groupBy, fetchedAt: new Date().toISOString(),
            recordCount: observations.reduce((count, row) => count + row.recordCount, 0),
            observations,
        };
    };
}

function readSnapshot<T>(read: (tx: ReadTransaction) => Promise<T>) {
    return db.transaction(async tx => {
        await tx.execute(sql`SET LOCAL statement_timeout = '15s'`);
        return read(tx);
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

// Pass the session populated by isStaff separately from the analytical arguments.
export async function fetchApprovedWasteData(session: StaffSession, query: WasteDataQuery) {
    return readSnapshot(prepareQuery(session, query, new Date()));
}

export type WasteDataset = Awaited<ReturnType<typeof fetchApprovedWasteData>>;

function analysisQuery(scope: AnalysisScope, aggregation: Aggregation, grouping?: RankingOptions | Grouping): WasteDataQuery {
    const groupBy = requiredDimension(aggregation, grouping);
    return groupBy ? { ...scope, groupBy } : scope;
}

export async function getWasteSummary(session: StaffSession, scope: AnalysisScope, aggregation: Aggregation) {
    const data = await fetchApprovedWasteData(session, analysisQuery(scope, aggregation));
    return summarizeWaste(data, aggregation);
}

export async function compareWaste(
    session: StaffSession, baseline: AnalysisScope, comparison: AnalysisScope, aggregation: Aggregation,
) {
    const now = new Date();
    const readBaseline = prepareQuery(session, analysisQuery(baseline, aggregation), now);
    const readComparison = prepareQuery(session, analysisQuery(comparison, aggregation), now);
    const [first, second] = await readSnapshot(async tx => [await readBaseline(tx), await readComparison(tx)] as const);
    return compareWasteData(first, second, aggregation);
}

export async function rankWaste(session: StaffSession, scope: AnalysisScope, options: RankingOptions) {
    const data = await fetchApprovedWasteData(session, analysisQuery(scope, options.aggregation, options));
    return rankWasteData(data, options);
}

export async function getWasteTrend(session: StaffSession, scope: AnalysisScope, interval: TrendInterval,
    aggregation: Aggregation = { method: 'sum' }) {
    validateInterval(interval);
    const data = await fetchApprovedWasteData(session, analysisQuery(scope, aggregation, interval));
    return wasteTrend(data, interval, aggregation);
}

export async function getWasteDistribution(session: StaffSession, scope: AnalysisScope, groupBy: Grouping) {
    if (!groupBy) throw new ApplicationError('VALIDATION_ERROR', 'Choose a distribution grouping.', 400);
    const data = await fetchApprovedWasteData(session, analysisQuery(scope, { method: 'sum' }, groupBy));
    return wasteDistribution(data, groupBy);
}

export async function getWasteComposition(
    session: StaffSession, scope: Omit<AnalysisScope, 'metric'>, categories: string[],
) {
    const resolveScope = prepareScope(session, scope, new Date());
    if (!Array.isArray(categories) || categories.length < 2 || categories.length > Object.keys(streamColumns).length) {
        throw new ApplicationError('VALIDATION_ERROR', 'Choose two or more disjoint waste categories.', 400);
    }
    const metrics = categories.map(resolveWasteMetric);
    assertDisjointMetrics(metrics);
    const expressions = metrics.map(metricExpression);
    const totals = sql.join(expressions.map(({ weight }) => sql`sum(${weight})::text`), sql`, `);
    const invalid = sql.join(expressions.map(item => item.invalid), sql` or `);
    return readSnapshot(async tx => {
        const { predicate, ...metadata } = await resolveScope(tx);
        const [row] = await tx.select({
            count: sql<string>`count(*)::text`,
            totals: sql<string[]>`json_build_array(${totals})`,
            invalid: sql<boolean>`bool_or(${invalid})`,
        }).from(submissions).where(predicate);
        if (!row || row.invalid) {
            throw new ApplicationError('INVALID_ANALYTICS_DATA', 'Invalid composition data.', 422);
        }
        const recordCount = checkedInteger(row.count);
        const groups = recordCount ? metrics.map((key, index) => ({
            key, hundredths: checkedInteger(row.totals[index]!),
        })) : [];
        return {
            ...metadata, metrics, recordCount, unit: 'kg' as const, fetchedAt: new Date().toISOString(),
            status: recordCount ? 'SUCCESS' as const : 'NO_DATA' as const,
            ...contributions(groups),
        };
    });
}

function submissionPredicate(weight: ReturnType<typeof metricExpression>['weight'], threshold: Threshold) {
    const kg = sql`(${weight}) / 100`;
    switch (threshold.operator) {
        case 'gt': return sql`${kg} > ${threshold.value}`;
        case 'gte': return sql`${kg} >= ${threshold.value}`;
        case 'lt': return sql`${kg} < ${threshold.value}`;
        case 'lte': return sql`${kg} <= ${threshold.value}`;
        case 'eq': return sql`${kg} = ${threshold.value}`;
        case 'between': return sql`${kg} between ${threshold.value} and ${threshold.upper}`;
    }
}

async function filterSubmissions(session: StaffSession, scope: AnalysisScope, threshold: Threshold) {
    const resolveScope = prepareScope(session, scope, new Date());
    const metric = resolveWasteMetric(scope.metric);
    const { weight, invalid } = metricExpression(metric);
    const condition = submissionPredicate(weight, threshold);
    return readSnapshot(async tx => {
        const { predicate, ...metadata } = await resolveScope(tx);
        const [counts] = await tx.select({
            total: sql<string>`count(*)::text`,
            matched: sql<string>`count(*) filter (where ${condition})::text`,
            invalid: sql<boolean>`bool_or(${invalid})`,
        }).from(submissions).where(predicate);
        if (!counts || counts.invalid) {
            throw new ApplicationError('INVALID_ANALYTICS_DATA', 'Invalid submission weight.', 422);
        }
        const recordCount = checkedInteger(counts.total);
        const matchedCount = checkedInteger(counts.matched);
        const rows = matchedCount ? await tx.select({
            id: submissions.id, date: submissions.date, collectionArea: submissions.mainCollectionArea,
            hundredths: sql<string>`(${weight})::text`,
        }).from(submissions).where(and(predicate, condition)).orderBy(submissions.date, submissions.id).limit(100) : [];
        return {
            ...metadata, metric, applyTo: 'submission' as const, threshold, unit: 'kg' as const,
            recordCount, matchedCount, truncated: matchedCount > rows.length, fetchedAt: new Date().toISOString(),
            status: recordCount ? 'SUCCESS' as const : 'NO_DATA' as const,
            entries: rows.map(({ hundredths, ...row }) => ({ ...row, value: checkedInteger(hundredths) / 100 })),
        };
    });
}

export async function filterWasteByThreshold(session: StaffSession, scope: AnalysisScope, options: ThresholdOptions) {
    requireStaff(session);
    validateThreshold(options);
    if (options.applyTo === 'submission') return filterSubmissions(session, scope, options.threshold);
    if (options.applyTo === 'group') {
        const query = analysisQuery(scope, options.aggregation, options.groupBy);
        return filterGroups(await fetchApprovedWasteData(session, query), options);
    }
    const now = new Date();
    const query = { ...scope, groupBy: options.groupBy };
    const baseline = prepareQuery(session, { ...query, period: options.baselinePeriod }, now);
    const comparison = prepareQuery(session, query, now);
    return readSnapshot(async tx => filterChanges(await baseline(tx), await comparison(tx), options));
}

// KPI definitions are editable. Reconstruct cumulative performance from the configured start,
// even when only a later slice of the recorded history was requested.
export async function getKpiPerformance(session: StaffSession, title: string, period?: ReportingPeriod) {
    requireStaff(session);
    if (typeof title !== 'string' || !title.trim()) {
        throw new ApplicationError('CLARIFICATION_REQUIRED', 'Specify a configured KPI title.', 400);
    }
    return readSnapshot(async tx => {
        const targets = await tx.select().from(kpiTarget)
            .where(sql`lower(${kpiTarget.title}) = lower(${title.trim()})`).limit(2);
        const target = targets[0];
        if (!target) throw new ApplicationError('NOT_FOUND', 'No configured KPI matches that title.', 404);
        if (targets.length > 1) throw new ApplicationError('CLARIFICATION_REQUIRED', 'Multiple KPI titles match.', 400);

        const { startDate, endDate, metricKey, aggregation, targetValue } = target;
        if (!Number.isSafeInteger(targetValue) || targetValue <= 0 || !target.unit?.trim() || metricKey === '' ||
            (aggregation === 'count') !== (metricKey === null || metricKey === 'submissions')) {
            throw new ApplicationError('INVALID_ANALYTICS_DATA', 'The configured KPI is incomplete.', 422);
        }
        if (metricKey && metricKey !== 'submissions') {
            const [column] = await tx.select({ type: wasteColumns.type }).from(wasteColumns)
                .where(and(eq(wasteColumns.columnName, metricKey), eq(wasteColumns.isActive, true)));
            if (!column || !['numeric', 'integer'].includes(column.type)) {
                throw new ApplicationError('INVALID_ANALYTICS_DATA', 'The KPI metric is unavailable.', 422);
            }
        }
        const requested = resolveReportingPeriod(period ?? { kind: 'range', startDate, endDate });
        const through = requested.endDate < requested.today ? requested.endDate : requested.today;
        const { observations, historyData } = await loadKpiHistory(target, tx, through);
        if (observations.some(row => Number(row.measured) !== Number(row.count) || row.value == null ||
            !Number.isFinite(Number(row.value)))) {
            throw new ApplicationError('INVALID_ANALYTICS_DATA', 'The KPI has missing or invalid measurements.', 422);
        }
        const entries = historyData.flatMap(point => {
            if (point.date < requested.startDate || point.date > through || point.value === undefined) return [];
            if (!Number.isFinite(point.value)) {
                throw new ApplicationError('INVALID_ANALYTICS_DATA', 'The KPI value exceeds the supported range.', 422);
            }
            return [{
                date: point.date, value: point.value, plannedValue: point.target,
                achieved: point.value >= targetValue, differenceFromTarget: point.value - targetValue,
            }];
        });
        const latest = entries.at(-1) ?? null;
        const [point] = target.collectionPointId == null ? [] : await tx.select({ name: collectionPoint.name })
            .from(collectionPoint).where(eq(collectionPoint.id, target.collectionPointId));
        return {
            title: target.title, targetValue, unit: target.unit, aggregation, metricKey: metricKey ?? 'submissions',
            period: requested, targetPeriod: { startDate, endDate }, definition: 'current' as const,
            filters: { collectionArea: point?.name ?? null, disposalMethod: target.disposalMethod },
            submissionStatus: 'Approved' as const, fetchedAt: new Date().toISOString(),
            recordCount: latest ? observations.reduce((sum, row) => sum + Number(row.count), 0) : 0,
            status: latest ? 'SUCCESS' as const : 'NO_DATA' as const, latest, entries,
        };
    });
}

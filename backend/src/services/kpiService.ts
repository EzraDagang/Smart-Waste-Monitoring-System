import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { kpiAggregationEnum, kpiTarget, mainDisposalMethodEnum, wasteColumns, wasteSubmissions } from '../db/schema.js';
import { ApplicationError } from '../utils/applicationError.js';
import { LogLevels, logService } from '../utils/logger.js';
import type { KpiAggregation, KpiDisposalMethod, KpiInput, UpdateKpiInput } from '../types/kpi.js';
import { buildKpiHistory } from '../utils/kpiHistory.js';

const log = (method: string, level: LogLevels, message: string, data?: unknown) => {
    logService('KpiService', method, level, message, data);
};

const invalid = (message: string) => new ApplicationError('VALIDATION_ERROR', message, 400);
const validDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const timestamp = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
};
const withinKpiDateSpan = (startDate: string, endDate: string) => {
    const latestEnd = new Date(`${startDate}T00:00:00Z`);
    latestEnd.setUTCFullYear(latestEnd.getUTCFullYear() + 10);
    return Date.parse(`${endDate}T00:00:00Z`) <= latestEnd.getTime();
};
const isKpiAggregation = (value: unknown): value is KpiAggregation =>
    typeof value === 'string' && kpiAggregationEnum.enumValues.some(option => option === value);
const isKpiDisposalMethod = (value: unknown): value is KpiDisposalMethod =>
    typeof value === 'string' && mainDisposalMethodEnum.enumValues.some(option => option === value);

async function validate(input: KpiInput) {
    // Reject missing or malformed fields, non-positive integer goals, invalid date ranges,
    // and metric/aggregation combinations (submissions can only be counted).
    if (!input || typeof input.title !== 'string' || typeof input.category !== 'string' || typeof input.unit !== 'string' ||
        typeof input.metricKey !== 'string' || typeof input.startDate !== 'string' || typeof input.endDate !== 'string' ||
        (input.collectionPointId !== null && (!Number.isSafeInteger(input.collectionPointId) || input.collectionPointId <= 0)) ||
        typeof input.disposalMethod !== 'string' ||
        !input.title.trim() || !input.category.trim() || !input.unit.trim() || !input.metricKey.trim() ||
        !Number.isSafeInteger(input.targetValue) || input.targetValue <= 0 ||
        !validDate(input.startDate) || !validDate(input.endDate) || input.endDate < input.startDate ||
        !withinKpiDateSpan(input.startDate, input.endDate) ||
        !isKpiAggregation(input.aggregation) ||
        (input.metricKey === 'submissions' ? input.aggregation !== 'count' : input.aggregation === 'count')) {
        throw invalid('Enter a metric, aggregation, title, category, positive integer target, and valid date range.');
    }
    // Other metrics must refer to an active numeric column that the submission schema exposes.
    if (input.metricKey !== 'submissions') {
        const [metric] = await db.select().from(wasteColumns).where(and(eq(wasteColumns.columnName, input.metricKey), eq(wasteColumns.isActive, true)));
        log("validate", LogLevels.DEBUG, `validating column with name: ${input.metricKey}`, metric)
        if (!metric || !['numeric', 'integer'].includes(metric.type)) {
            throw invalid('Metric must be an active numeric waste submission column.');
        }
    }
    // An empty method means no filter; otherwise it must match a supported disposal method.
    if (input.disposalMethod && !isKpiDisposalMethod(input.disposalMethod)) {
        throw invalid('Invalid disposal method.');
    }
}

function statusFor(value: number, target: typeof kpiTarget.$inferSelect) {
    if (value >= target.targetValue) return 'Achieved' as const;
    if (target.aggregation === 'average') return 'Behind' as const;
    const start = Date.parse(`${target.startDate}T00:00:00Z`);
    const end = Date.parse(`${target.endDate}T00:00:00Z`);
    const elapsed = Math.max(0, Math.min(1, (Date.now() - start) / Math.max(1, end - start)));
    return value / target.targetValue >= elapsed ? 'On Track' as const : 'Behind' as const;
}

export async function loadKpiHistory(target: typeof kpiTarget.$inferSelect, reader: Pick<typeof db, 'select'> = db,
    throughDate = target.endDate) {
    if (!validDate(target.startDate) || !validDate(target.endDate) ||
        target.endDate < target.startDate || !withinKpiDateSpan(target.startDate, target.endDate)) {
        throw new ApplicationError('INVALID_KPI_DATE_RANGE', 'KPI target has an invalid date range.', 500);
    }
    // Count submissions as rows; otherwise quote the configured metric column for aggregation.
    const metric = target.aggregation === 'count' || target.metricKey === 'submissions' ? sql`1` : sql.identifier(target.metricKey!);
    // Only approved submissions within the KPI period contribute to progress.
    // Optional scope fields narrow the results when they have a value.
    const filters = and(
        eq(wasteSubmissions.status, 'Approved'),
        gte(wasteSubmissions.date, target.startDate),
        lte(wasteSubmissions.date, throughDate < target.endDate ? throughDate : target.endDate),
        target.collectionPointId != null ? sql`${sql.identifier('collection_point_id')} = ${target.collectionPointId}` : undefined,
        target.disposalMethod ? eq(wasteSubmissions.mainDisposalMethod, target.disposalMethod) : undefined,
    );
    // Aggregate each day's matching rows according to the KPI's selected rule.
    const expression = target.aggregation === 'count' ? sql<number>`count(*)` :
        target.aggregation === 'average' ? sql<number>`avg(${metric}::numeric)` : sql<number>`sum(${metric}::numeric)`;
    const observations = await reader.select({
        date: wasteSubmissions.date, value: expression, count: sql<number>`count(*)`,
        measured: sql<number>`count(${metric})`,
    })
        .from(wasteSubmissions).where(filters).groupBy(wasteSubmissions.date).orderBy(wasteSubmissions.date);

    // Build a cumulative chart: sums and counts accumulate daily; averages use
    // the total number of matching rows so days with more submissions weigh more.
    let total = 0;
    let count = 0;
    const observedValues = observations.map((point) => {
        // Convert the day's matching row count to a number for cumulative calculations.
        const rows = Number(point.count);
        // For averages, turn the daily mean back into a daily sum (mean × rows);
        // for sums or counts, the daily aggregate can be added directly.
        total += target.aggregation === 'average' ? Number(point.value ?? 0) * rows : Number(point.value ?? 0);
        // Track the total rows so cumulative averages can be weighted correctly.
        count += rows;
        return { date: point.date, value: target.aggregation === 'average' ? (count > 0 ? total / count : 0) : total };
    });
    // Include a planned target for every day, but never invent actual observations.
    const historyData = buildKpiHistory(target.startDate, target.endDate, target.targetValue, observedValues, target.aggregation);
    return { historyData, observations, observedValues };
}

async function withProgress(target: typeof kpiTarget.$inferSelect) {
    const { historyData, observedValues } = await loadKpiHistory(target);
    // The most recent observation is the current progress; no observations means zero.
    const currentValue = observedValues.at(-1)?.value ?? 0;
    // Normalize nullable database fields for the API and calculate the live status.
    return {
        ...target, id: String(target.id), unit: target.unit ?? '', category: target.category ?? '',
         metricKey: target.metricKey ?? 'submissions', collectionPointId: target.collectionPointId ?? null,
        disposalMethod: target.disposalMethod ?? '', archived: target.archived ?? false, currentValue,
        status: statusFor(currentValue, target),
        historyData,
    };
}

class KpiService {
    async getKpiTargets() {
        log('getKpiTargets', LogLevels.DEBUG, 'Fetching KPI targets and progress');
        try {
            const targets = await db.select().from(kpiTarget).orderBy(kpiTarget.id);
            const results = await Promise.all(targets.map(withProgress));
            log('getKpiTargets', LogLevels.DEBUG, 'Successfully fetched KPI targets', { count: results.length });
            return results;
        } catch (error) {
            log('getKpiTargets', LogLevels.ERROR, 'Error fetching KPI targets', error);
            throw error;
        }
    }

    async createKpiTarget(input: KpiInput) {
        log('createKpiTarget', LogLevels.DEBUG, 'Creating KPI target');
        try {
            await validate(input);
            const [created] = await db.insert(kpiTarget).values({
                ...input, title: input.title.trim(), category: input.category.trim(), unit: input.unit.trim(),
                metricKey: input.metricKey === 'submissions' ? null : input.metricKey,
                 collectionPointId: input.collectionPointId, disposalMethod: (input.disposalMethod || null) as typeof kpiTarget.$inferInsert.disposalMethod,
                archived: false,
            }).returning();
            if (!created) throw new ApplicationError('INTERNAL_ERROR', 'KPI target was not returned after creation.', 500);
            const result = await withProgress(created);
            log('createKpiTarget', LogLevels.INFO, 'Successfully created KPI target', { id: created.id });
            return result;
        } catch (error) {
            log('createKpiTarget', error instanceof ApplicationError && error.statusCode < 500 ? LogLevels.WARN : LogLevels.ERROR,
                'Failed to create KPI target', error);
            throw error;
        }
    }

    async updateKpiTarget(id: number, changes: UpdateKpiInput) {
        log('updateKpiTarget', LogLevels.DEBUG, 'Updating KPI target', { id });
        try {
            const [previous] = await db.select().from(kpiTarget).where(eq(kpiTarget.id, id));
            if (!previous) throw new ApplicationError('NOT_FOUND', 'KPI target not found.', 404);
            if (previous.archived) throw new ApplicationError('KPI_ARCHIVED', 'Unarchive this KPI target before editing it.', 409);
            const input: KpiInput = {
                title: previous.title, targetValue: previous.targetValue, unit: previous.unit ?? '',
                startDate: previous.startDate, endDate: previous.endDate, category: previous.category ?? '',
                metricKey: previous.metricKey ?? 'submissions', aggregation: previous.aggregation,
                 collectionPointId: previous.collectionPointId ?? null, disposalMethod: previous.disposalMethod ?? '', ...changes,
            };
            await validate(input);
            const [updated] = await db.update(kpiTarget).set({
                ...input, title: input.title.trim(), category: input.category.trim(), unit: input.unit.trim(),
                metricKey: input.metricKey === 'submissions' ? null : input.metricKey,
                 collectionPointId: input.collectionPointId, disposalMethod: (input.disposalMethod || null) as typeof kpiTarget.$inferInsert.disposalMethod,
                archived: false,
            }).where(and(eq(kpiTarget.id, id), sql`${kpiTarget.archived} is not true`)).returning();
            if (!updated) {
                const [current] = await db.select().from(kpiTarget).where(eq(kpiTarget.id, id));
                if (!current) throw new ApplicationError('NOT_FOUND', 'KPI target not found.', 404);
                throw new ApplicationError('KPI_ARCHIVED', 'Unarchive this KPI target before editing it.', 409);
            }
            const result = await withProgress(updated);
            log('updateKpiTarget', LogLevels.INFO, 'Successfully updated KPI target', { id });
            return result;
        } catch (error) {
            log('updateKpiTarget', error instanceof ApplicationError && error.statusCode < 500 ? LogLevels.WARN : LogLevels.ERROR,
                'Failed to update KPI target', { id, error });
            throw error;
        }
    }

    async setKpiTargetArchived(id: number, archived: boolean) {
        const [updated] = await db.update(kpiTarget).set({ archived })
            .where(eq(kpiTarget.id, id)).returning({ id: kpiTarget.id });
        if (!updated) throw new ApplicationError('NOT_FOUND', 'KPI target not found.', 404);
    }

    async deleteKpiTarget(id: number) {
        log('deleteKpiTarget', LogLevels.DEBUG, 'Deleting KPI target', { id });
        try {
            const [deleted] = await db.delete(kpiTarget).where(eq(kpiTarget.id, id)).returning({ id: kpiTarget.id });
            if (!deleted) throw new ApplicationError('NOT_FOUND', 'KPI target not found.', 404);
            log('deleteKpiTarget', LogLevels.INFO, 'Successfully deleted KPI target', { id });
        } catch (error) {
            log('deleteKpiTarget', error instanceof ApplicationError && error.statusCode < 500 ? LogLevels.WARN : LogLevels.ERROR,
                'Failed to delete KPI target', { id, error });
            throw error;
        }
    }
}

export default new KpiService();

import { z } from 'zod';
import { dataResourceEnum, mainDisposalMethodEnum } from '../db/schema.js';
import { wasteMetrics } from '../utils/wasteMetricRegistry.js';
import type { WasteMetric } from '../utils/wasteMetricRegistry.js';
import { ApplicationError } from '../utils/applicationError.js';

export const maxAnalyticalCalls = 3;
const year = z.int().min(1).max(9999);
const period = z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('year'), year }),
    z.strictObject({ kind: z.literal('month'), year, month: z.int().min(1).max(12) }),
    z.strictObject({ kind: z.literal('quarter'), year, quarter: z.int().min(1).max(4) }),
    z.strictObject({ kind: z.literal('range'), startDate: z.iso.date(), endDate: z.iso.date() }),
    z.strictObject({ kind: z.literal('relative'), period: z.enum([
        'thisYear', 'lastYear', 'thisMonth', 'lastMonth', 'thisQuarter', 'lastQuarter',
        'yearToDate', 'pastSixMonths', 'previousTwelveMonths',
    ]) }),
]);

const metric = z.enum(Object.keys(wasteMetrics) as WasteMetric[]);
const entity = z.string().trim().min(1).max(200);
const filters = z.strictObject({
    period,
    collectionArea: entity.optional(),
    dataResource: z.enum(dataResourceEnum.enumValues).optional(),
    disposalMethod: z.enum(mainDisposalMethodEnum.enumValues).optional(),
});
const scope = filters.extend({ metric });

// A correction can replace only the scope of one saved analysis. Its operation,
// aggregation, conditions and other arguments always come from the owned snapshot.
const editScope = filters.extend({
    metric: metric.optional(),
    period: z.strictObject({ kind: z.literal('range'), startDate: z.iso.date(), endDate: z.iso.date() }),
});
export const filterEdit = z.strictObject({
    index: z.int().min(0).max(maxAnalyticalCalls - 1),
    scope: editScope,
    baseline: editScope.optional(),
});
export type FilterEdit = z.output<typeof filterEdit>;
const dimensions = ['collectionArea', 'dataResource', 'disposalMethod'] as const;
const groups = [...dimensions, 'day', 'month', 'quarter', 'year'] as const;
const groupBy = z.enum(groups);
const aggregation = z.union([
    z.strictObject({ method: z.enum(['sum', 'count']) }),
    z.strictObject({ method: z.enum(['average', 'min', 'max']), per: z.enum(['submission', ...groups]) }),
]);
const threshold = z.union([
    z.strictObject({ operator: z.enum(['gt', 'gte', 'lt', 'lte', 'eq']), value: z.number() }),
    z.strictObject({ operator: z.literal('between'), value: z.number(), upper: z.number() }),
]);
const options = z.discriminatedUnion('applyTo', [
    z.strictObject({ applyTo: z.literal('submission'), threshold }),
    z.strictObject({ applyTo: z.literal('group'), groupBy, aggregation, threshold }),
    z.strictObject({
        applyTo: z.literal('percentageChange'), groupBy: z.enum(dimensions), baselinePeriod: period, threshold,
    }),
]);
const field = z.enum(['metric', 'period', 'baselinePeriod', 'comparisonPeriod', 'collectionArea',
    'aggregation', 'per', 'groupBy', 'interval', 'limit', 'threshold', 'title', 'unit', 'intent']);

export const analyticalTools = {
    getWasteSummary: {
        description: 'Sum weights, count approved submissions, or find an average, minimum or maximum with a specified basis.',
        parameters: z.strictObject({ scope, aggregation }),
    },
    compareWaste: {
        description: 'Compare two periods, two collection areas or two disjoint metrics. Change one dimension only.',
        parameters: z.strictObject({ baseline: scope, comparison: scope, aggregation }),
    },
    rankWaste: {
        description: 'Rank groups by their aggregate. Highest and lowest use limit 1. Include ties.',
        parameters: z.strictObject({ scope, aggregation, groupBy, sortOrder: z.enum(['ASC', 'DESC']), limit: z.int().min(1).max(100) }),
    },
    getWasteTrend: {
        description: 'Historical series with changes between adjacent periods.',
        parameters: z.strictObject({ scope, aggregation, interval: z.enum(['month', 'quarter', 'year']) }),
    },
    getWasteDistribution: {
        description: 'Totals and shares of one metric by group. For an area share of campus, group by collectionArea without an area filter.',
        parameters: z.strictObject({ scope, groupBy }),
    },
    getWasteComposition: {
        description: 'Shares of two or more mutually exclusive metrics, with their combined total as denominator.',
        parameters: z.strictObject({ scope: filters, categories: z.array(metric).min(2).max(7) }),
    },
    filterWasteByThreshold: {
        description: 'Filter individual submissions, aggregate groups or signed percentage changes. Reductions over 10% use lt -10. Between includes both ends.',
        parameters: z.strictObject({ scope, options }),
    },
    getKpiPerformance: {
        description: 'Retrieve recorded performance of a named configured KPI. Omit period to use its configured dates.',
        parameters: z.strictObject({ title: entity, period: period.optional() }),
    },
    requestClarification: {
        description: 'Identify missing fields. Retain explicit filters in known. For two separate years being compared, use comparisonYears.',
        parameters: z.strictObject({
            fields: z.array(field).min(1).max(field.options.length),
            known: scope.partial().optional(),
            comparisonYears: z.strictObject({ baseline: year, comparison: year }).optional(),
        }),
    },
    handleUnsupportedRequest: {
        description: 'Decline unavailable requests. Use unsupportedAnalysis for descriptive waste analyses the available tools cannot compute.',
        parameters: z.strictObject({ reason: z.enum(['causal', 'forecast', 'recommendation', 'external',
            'modification', 'unsupportedUnit', 'unsupportedAnalysis', 'tooComplex', 'outOfScope']) }),
    },
};

type ToolName = keyof typeof analyticalTools;
export type AnalyticalCall = {
    [K in ToolName]: { name: K; args: z.output<typeof analyticalTools[K]['parameters']> }
}[ToolName];

export function invalidToolCall(): never {
    throw new ApplicationError('INVALID_TOOL_CALL', 'The assistant returned an invalid analysis request.', 502);
}

export function parseToolCall(name: unknown, args: unknown): AnalyticalCall {
    if (typeof name !== 'string' || !Object.hasOwn(analyticalTools, name)) return invalidToolCall();
    const parsed = analyticalTools[name as ToolName].parameters.safeParse(args);
    if (!parsed.success) return invalidToolCall();
    // The same registry key selects both the validator and the discriminant.
    return { name, args: parsed.data } as AnalyticalCall;
}

// Generate provider declarations from the same strict objects used to check incoming arguments.
export const toolDeclarations = Object.entries(analyticalTools).map(([name, tool]) => {
    const schema = z.toJSONSchema(tool.parameters, {
        target: 'draft-7', io: 'input',
        override({ jsonSchema }) {
            if (jsonSchema.const !== undefined) {
                jsonSchema.enum = [jsonSchema.const];
                delete jsonSchema.const;
            }
            // The discriminators make the union branches mutually exclusive.
            if (jsonSchema.oneOf) {
                jsonSchema.anyOf = jsonSchema.oneOf;
                delete jsonSchema.oneOf;
            }
            // Keep the ISO date format without the validator's regex.
            if (jsonSchema.format === 'date') delete jsonSchema.pattern;
        },
    });
    delete schema.$schema;
    return { name, description: tool.description, parametersJsonSchema: schema };
});

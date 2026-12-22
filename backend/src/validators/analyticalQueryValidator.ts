import { invalidToolCall, maxAnalyticalCalls, parseToolCall } from '../config/analyticalTools.js';
import type { AnalyticalCall } from '../config/analyticalTools.js';
import { comparisonDimension, requiredDimension } from '../utils/analyticalCalculations.js';
import { resolveReportingPeriod } from '../utils/reportingPeriodResolver.js';
import type { ReportingPeriod } from '../utils/reportingPeriodResolver.js';
import { assertDisjointMetrics } from '../utils/wasteMetricRegistry.js';
import { validateThreshold } from '../utils/wasteFilters.js';
import { ApplicationError } from '../utils/applicationError.js';

type Scope = Extract<AnalyticalCall, { name: 'getWasteSummary' }>['args']['scope'];
type Clarification = Extract<AnalyticalCall, { name: 'requestClarification' }>;
type Field = Clarification['args']['fields'][number];

function clarification(field: Field, calls: AnalyticalCall[]): Clarification {
    const call = calls[0];
    const known: Clarification['args']['known'] =
        calls.length === 1 && call && 'scope' in call.args ? { ...call.args.scope } : undefined;
    if (known && field === 'period') delete known.period;
    if (known && field === 'collectionArea') delete known.collectionArea;
    return { name: 'requestClarification', args: { fields: [field], known } };
}

function comparisonScope(scope: Scope, now: Date) {
    const { collectionArea, dataResource, disposalMethod, metric } = scope;
    return { metric, period: resolveReportingPeriod(scope.period, now), filters: { collectionArea, dataResource, disposalMethod } };
}

function validateOperation(call: AnalyticalCall, now: Date) {
    switch (call.name) {
        case 'compareWaste':
            comparisonDimension(comparisonScope(call.args.baseline, now),
                comparisonScope(call.args.comparison, now), call.args.aggregation);
            break;
        case 'rankWaste':
            requiredDimension(call.args.aggregation, call.args);
            break;
        case 'getWasteTrend':
            requiredDimension(call.args.aggregation, call.args.interval);
            break;
        case 'getWasteComposition':
            assertDisjointMetrics(call.args.categories);
            break;
        case 'filterWasteByThreshold': {
            const { options, scope } = call.args;
            validateThreshold(options);
            if (options.applyTo === 'percentageChange' &&
                resolveReportingPeriod(options.baselinePeriod, now).endDate >= resolveReportingPeriod(scope.period, now).startDate) {
                throw new ApplicationError('VALIDATION_ERROR', 'The baseline must precede the comparison period.', 400);
            }
            break;
        }
    }
}

function filtersOf(call: AnalyticalCall) {
    const filters: { period?: ReportingPeriod | undefined; collectionArea?: string | undefined }[] = [];
    if ('scope' in call.args) filters.push(call.args.scope);
    if (call.name === 'compareWaste') filters.push(call.args.baseline, call.args.comparison);
    if (call.name === 'getKpiPerformance') filters.push(call.args);
    if (call.name === 'requestClarification' && call.args.known) filters.push(call.args.known);
    if (call.name === 'filterWasteByThreshold' && call.args.options.applyTo === 'percentageChange') {
        filters.push({ period: call.args.options.baselinePeriod });
    }
    return filters;
}

function normalize(text: string) {
    return text.toLowerCase().trim().replace(/\s+/g, ' ');
}

const relativePhrases = {
    thisYear: /\b(this|current) year\b/i, lastYear: /\blast year\b/i,
    thisMonth: /\b(this|current) month\b/i, lastMonth: /\b(last|previous) month\b/i,
    thisQuarter: /\b(this|current) quarter\b/i, lastQuarter: /\b(last|previous) quarter\b/i,
    yearToDate: /\b(year[ -]to[ -]date|ytd)\b/i,
    pastSixMonths: /\b(past|last|rolling) (6|six) months\b/i,
    previousTwelveMonths: /\b(previous|last|past) (12|twelve) (complete |completed |calendar )?months\b/i,
};

// Cross-check unambiguous literal dates and entity names independently of the interpreter.
function inconsistentField(question: string, calls: AnalyticalCall[], previous: AnalyticalCall | undefined, now: Date) {
    const text = normalize(question);
    const prior = previous ? filtersOf(previous) : [];
    const filters = calls.flatMap(filtersOf);
    const periods = filters.flatMap(filter => filter.period ? [filter.period] : []);
    const ranges = periods.map(period => resolveReportingPeriod(period, now));
    for (const { collectionArea } of filters) {
        if (collectionArea && !text.includes(normalize(collectionArea)) &&
            !prior.some(filter => filter.collectionArea && normalize(filter.collectionArea) === normalize(collectionArea))) {
            return 'collectionArea';
        }
    }
    for (const call of calls) {
        if (call.name === 'getKpiPerformance' && !text.includes(normalize(call.args.title)) &&
            !(previous?.name === 'getKpiPerformance' && previous.args.title === call.args.title)) return 'title';
    }
    const years = [...text.matchAll(/\b(?:19|20)\d{2}\b(?!\s*(?:kg\b|kilograms?\b|%|submissions?\b))/g)];
    const dates = text.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
    if (years.some(([year]) => !ranges.some(range =>
        range.startDate.slice(0, 4) === year || range.endDate.slice(0, 4) === year))) return 'period';
    if (dates.some(date => !ranges.some(range => range.startDate === date || range.endDate === date))) return 'period';
    const relatives = Object.entries(relativePhrases).filter(([, pattern]) => pattern.test(text));
    if (relatives.some(([key]) => !periods.some(period => period.kind === 'relative' && period.period === key))) {
        return 'period';
    }
    const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september',
        'october', 'november', 'december'];
    for (const match of text.matchAll(/\b([a-z]+)\s+((?:19|20)\d{2})\b/g)) {
        const month = months.indexOf(match[1]!) + 1;
        if (!month) continue;
        const prefix = match[2] + '-' + String(month).padStart(2, '0');
        if (!ranges.some(range => range.startDate.startsWith(prefix) || range.endDate.startsWith(prefix))) return 'period';
    }
    if (periods.length && !prior.some(filter => filter.period) && !years.length && !dates.length && !relatives.length &&
        !/\b(today|yesterday|last|previous|current|this|past|ago)\b/i.test(text)) return 'period';
    return undefined;
}

export function validateInterpretation(raw: { name: unknown; args: unknown }[], question: string,
    previous?: AnalyticalCall, now = new Date()): AnalyticalCall[] {
    if (!Array.isArray(raw) || raw.length === 0) return invalidToolCall();
    if (raw.length > maxAnalyticalCalls) return [{ name: 'handleUnsupportedRequest', args: { reason: 'tooComplex' } }];
    const calls = raw.map(call => parseToolCall(call?.name, call?.args));
    const control = calls.find(call => call.name === 'requestClarification' || call.name === 'handleUnsupportedRequest');
    if (control) {
        if (calls.length !== 1) return invalidToolCall();
        if (control.name === 'requestClarification' && control.args.known?.period) {
            resolveReportingPeriod(control.args.known.period, now);
        }
        return calls;
    }
    if (/\b(?:tonnes?|tons?|pounds?|lbs?|litres?|liters?|grams?)\b/i.test(question) &&
        calls.some(call => call.name !== 'getKpiPerformance')) {
        return [{ name: 'handleUnsupportedRequest', args: { reason: 'unsupportedUnit' } }];
    }
    for (const call of calls) validateOperation(call, now);
    const conflict = inconsistentField(question, calls, previous, now);
    return conflict ? [clarification(conflict, calls)] : calls;
}

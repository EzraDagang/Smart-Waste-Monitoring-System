import { z } from 'zod';
import { invalidToolCall, maxAnalyticalCalls, parseToolCall } from '../config/analyticalTools.js';
import type { AnalyticalCall, FilterEdit } from '../config/analyticalTools.js';
import { comparisonDimension, requiredDimension } from '../utils/analyticalCalculations.js';
import { resolveReportingPeriod } from '../utils/reportingPeriodResolver.js';
import type { ReportingPeriod } from '../utils/reportingPeriodResolver.js';
import { assertDisjointMetrics, resolveWasteMetric } from '../utils/wasteMetricRegistry.js';
import { validateThreshold } from '../utils/wasteFilters.js';
import { requestedStatistic } from '../utils/unsupportedAnalysis.js';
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
    if (call.name === 'requestClarification') {
        if (call.args.known) filters.push(call.args.known);
        if (call.args.comparisonYears) {
            for (const year of Object.values(call.args.comparisonYears)) filters.push({ period: { kind: 'year', year } });
        }
    }
    if (call.name === 'filterWasteByThreshold' && call.args.options.applyTo === 'percentageChange') {
        filters.push({ period: call.args.options.baselinePeriod });
    }
    return filters;
}

function normalize(text: string) {
    return text.toLowerCase().trim().replace(/\s+/g, ' ');
}

// Ignore saved prose, rows and calculated values. Recheck the entire batch against
// today's registry before dispatch, without asking the model to reinterpret history.
const savedAnalysis = z.object({
    status: z.enum(['SUCCESS', 'NO_DATA']),
    model: z.string().min(1),
    analyses: z.array(z.object({ name: z.string(), args: z.unknown() })).min(1).max(maxAnalyticalCalls),
});

export function validateSavedAnalysis(snapshot: unknown, now = new Date()) {
    const parsed = savedAnalysis.safeParse(snapshot);
    if (parsed.success) {
        try {
            const calls = parsed.data.analyses.map(({ name, args }) => {
                const call = parseToolCall(name, args);
                if (call.name === 'requestClarification' || call.name === 'handleUnsupportedRequest') return invalidToolCall();
                for (const { period } of filtersOf(call)) if (period) resolveReportingPeriod(period, now);
                validateOperation(call, now);
                return call;
            });
            return { model: parsed.data.model, calls };
        } catch (error) {
            if (!(error instanceof ApplicationError)) throw error;
        }
    }
    throw new ApplicationError('RERUN_UNAVAILABLE', 'This message has no compatible saved analysis. Ask a new question.', 422);
}

export function correctFilters(call: ReturnType<typeof validateSavedAnalysis>['calls'][number] | undefined,
    { scope, baseline }: FilterEdit): AnalyticalCall {
    const invalid = () => new ApplicationError('VALIDATION_ERROR', 'Check the filters for this analysis.', 400);
    if (!call) throw invalid();
    let args;
    if (call.name === 'compareWaste') {
        if (!baseline) throw invalid();
        args = { ...call.args, baseline, comparison: scope };
    } else if (call.name === 'filterWasteByThreshold' && call.args.options.applyTo === 'percentageChange') {
        if (!baseline || Object.keys(baseline).length !== 1) throw invalid();
        args = { scope, options: { ...call.args.options, baselinePeriod: baseline.period } };
    } else {
        if (baseline) throw invalid();
        args = call.name === 'getKpiPerformance' ? { title: call.args.title, ...scope } : { ...call.args, scope };
    }
    let updated;
    try {
        updated = parseToolCall(call.name, args);
    } catch {
        throw invalid();
    }
    const now = new Date();
    for (const { period } of filtersOf(updated)) if (period) resolveReportingPeriod(period, now);
    validateOperation(updated, now);
    return updated;
}

const relativePhrases = {
    thisYear: /\b(this|current) year\b/i, lastYear: /\blast year\b/i,
    thisMonth: /\b(this|current) month\b/i, lastMonth: /\b(last|previous) month\b/i,
    thisQuarter: /\b(this|current) quarter\b/i, lastQuarter: /\b(last|previous) quarter\b/i,
    yearToDate: /\b(year[ -]to[ -]date|ytd)\b/i,
    pastSixMonths: /\b(past|last|rolling) (6|six) months\b/i,
    previousTwelveMonths: /\b(previous|last|past) (12|twelve) (complete |completed |calendar )?months\b/i,
};

// For a single explicit replacement, preserve the rest of the validated operation
// even if the interpreter dropped a filter. Leave broader requests to normal validation.
function mergeFollowUp(previous: AnalyticalCall, current: AnalyticalCall, question: string): AnalyticalCall {
    const replacement = normalize(question).replace(/^(?:now )?(?:what about |how about |show me |use |for )?/, '')
        .replace(/[.?!]+$/, '').replace(/ instead$/, '').trim();
    const yearOnly = /^(?:19|20)\d{2}$/.test(replacement);
    if (previous.name === 'requestClarification' && 'scope' in current.args) {
        const { known, fields } = previous.args;
        if (known && fields.length === 1 && fields[0] === 'period' && yearOnly) {
            return parseToolCall(current.name, { ...current.args, scope: {
                ...current.args.scope, ...known, period: { kind: 'year', year: Number(replacement) },
            } });
        }
    }
    const years = previous.name === 'requestClarification' && previous.args.fields.includes('metric')
        ? previous.args.comparisonYears : undefined;
    if (!years && current.name !== previous.name && current.name !== 'getWasteSummary') return current;
    if (yearOnly && 'scope' in previous.args && previous.args.scope.period.kind === 'year' &&
        !(previous.name === 'filterWasteByThreshold' && previous.args.options.applyTo === 'percentageChange')) {
        const period = { kind: 'year', year: Number(replacement) };
        return parseToolCall(previous.name, { ...previous.args, scope: { ...previous.args.scope, period } });
    }
    // "Total food waste" also names a registry alias, but "total" explicitly
    // changes the aggregation if the previous answer was an average.
    if (replacement.startsWith('total ')) return current;
    let metric;
    try {
        // Here the pending question explicitly requested a category, not a disposal filter.
        metric = years && replacement === 'anaerobic digestion' ? 'foodWasteAnaerobic' : resolveWasteMetric(replacement);
    } catch (error) {
        if (error instanceof ApplicationError) return current;
        throw error;
    }
    if (years && previous.name === 'requestClarification' &&
        (current.name === 'compareWaste' || current.name === 'getWasteSummary')) {
        const side = (year: number) => ({ ...previous.args.known, metric, period: { kind: 'year', year } });
        return parseToolCall('compareWaste', {
            baseline: side(years.baseline), comparison: side(years.comparison), aggregation: current.args.aggregation,
        });
    }
    if (previous.name === 'compareWaste') {
        const { baseline, comparison, aggregation } = previous.args;
        if (baseline.metric === comparison.metric && aggregation.method !== 'count') {
            return { name: 'compareWaste', args: {
                baseline: { ...baseline, metric }, comparison: { ...comparison, metric }, aggregation,
            } };
        }
    } else if ('scope' in previous.args && 'metric' in previous.args.scope) {
        return parseToolCall(previous.name, { ...previous.args, scope: { ...previous.args.scope, metric } });
    }
    return current;
}

// Only infer a pair from a short year answer when the previous prompt explicitly
// asked for two periods. A dash in an ordinary summary may mean an inclusive range.
function comparisonFields(call: Clarification, question: string, previous?: AnalyticalCall) {
    const args = call.args;
    const fields = new Set(args.fields);
    const text = normalize(question);
    const comparing = /\b(?:compare|comparing|comparison)\b/.test(text);
    const timeComparison = comparing && !/\b(?:and|with|versus|vs|areas?|ptjs?|locations?|categories|\d{4})\b/.test(text);
    const prior = previous?.name === 'requestClarification' ? previous.args : undefined;
    const askedBoth = prior?.fields.includes('baselinePeriod') && prior.fields.includes('comparisonPeriod');
    const years = Array.from(text.matchAll(/\b(?:19|20)\d{2}\b(?!-\d{2}\b|\s*(?:kg\b|%|submissions?\b))/g), m => Number(m[0]));
    const shortAnswer = askedBoth && fields.has('metric') &&
        /^\d{4}\s*(?:[-\u2013\u2014]|and|vs\.?|versus)\s*\d{4}\b/.test(text);
    if (shortAnswer && years.length === 2 && years[0] !== years[1]) {
        args.comparisonYears = { baseline: Math.min(...years), comparison: Math.max(...years) };
    } else if (args.comparisonYears) {
        const { baseline, comparison } = args.comparisonYears;
        if ((!comparing && !askedBoth) || years.length !== 2 || baseline === comparison ||
            !years.includes(baseline) || !years.includes(comparison)) delete args.comparisonYears;
    }
    if (args.comparisonYears) {
        if (args.known) delete args.known.period;
        fields.delete('period');
        fields.delete('baselinePeriod');
        fields.delete('comparisonPeriod');
        if (!fields.size) fields.add('intent');
    } else if ((timeComparison && fields.has('period')) ||
        (fields.has('baselinePeriod') && fields.has('comparisonPeriod'))) {
        fields.delete('period');
        fields.add('baselinePeriod');
        fields.add('comparisonPeriod');
        if (args.known) delete args.known.period;
    }
    args.fields = [...fields];
}

// Clarification parameters can become trusted context on the next turn. Do not
// carry a fabricated area or date forward merely because it appeared in "known".
function checkKnown(call: Clarification, question: string, previous: AnalyticalCall | undefined, now: Date) {
    const { known, fields } = call.args;
    if (!known) return;
    const prior = previous ? filtersOf(previous) : [];
    const area = known.collectionArea && normalize(known.collectionArea);
    if (area && (fields.includes('collectionArea') || (!normalize(question).includes(area) &&
        !prior.some(filter => filter.collectionArea && normalize(filter.collectionArea) === area)))) {
        delete known.collectionArea;
        if (!fields.includes('collectionArea')) fields.push('collectionArea');
    }
    if (known.period) {
        const period = resolveReportingPeriod(known.period, now);
        const inherited = prior.some(filter => {
            if (!filter.period) return false;
            const range = resolveReportingPeriod(filter.period, now);
            return range.startDate === period.startDate && range.endDate === period.endDate;
        });
        const dateOnly: Clarification = { name: call.name, args: { fields, known: { period: known.period } } };
        if (fields.includes('period') || inconsistentField(question, [dateOnly], inherited ? previous : undefined, now) === 'period') {
            delete known.period;
            if (!fields.includes('period')) fields.push('period');
        }
    }
}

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

// Check the question independently of the provider's choice of tool or aggregation.
// A partial answer to a compound question could otherwise hide a missing calculation.
function requiresUnavailableAnalysis(question: string, raw: { name: unknown; args: unknown }[]) {
    if (!requestedStatistic(question)) return false;
    const single = raw.length === 1 ? raw[0] : undefined;
    if (single?.name === 'handleUnsupportedRequest') {
        const call = parseToolCall(single.name, single.args);
        // Preserve specific refusals such as forecasts and unrelated questions.
        return call.name === 'handleUnsupportedRequest' && call.args.reason === 'outOfScope' &&
            /\b(?:waste|landfill|recyclables|compost|submissions?)\b/i.test(question);
    }
    if (single?.name === 'getKpiPerformance' && /\bkpi\b/i.test(question)) {
        const call = parseToolCall(single.name, single.args);
        // A statistical term inside an explicitly named KPI can be part of its title.
        if (call.name === 'getKpiPerformance') {
            return Boolean(requestedStatistic(normalize(question).replace(normalize(call.args.title), '')));
        }
    }
    return true;
}

export function validateInterpretation(raw: { name: unknown; args: unknown }[], question: string,
    previous?: AnalyticalCall, now = new Date()): AnalyticalCall[] {
    if (!Array.isArray(raw) || raw.length === 0) return invalidToolCall();
    if (raw.length > maxAnalyticalCalls) return [{ name: 'handleUnsupportedRequest', args: { reason: 'tooComplex' } }];
    if (requiresUnavailableAnalysis(question, raw)) {
        return [{ name: 'handleUnsupportedRequest', args: { reason: 'unsupportedAnalysis' } }];
    }
    const calls = raw.map(call => parseToolCall(call?.name, call?.args));
    const control = calls.find(call => call.name === 'requestClarification' || call.name === 'handleUnsupportedRequest');
    if (control) {
        if (calls.length !== 1) return invalidToolCall();
        if (control.name === 'requestClarification') {
            comparisonFields(control, question, previous);
            checkKnown(control, question, previous, now);
        }
        return calls;
    }
    if (/\b(?:tonnes?|tons?|pounds?|lbs?|litres?|liters?|grams?)\b/i.test(question) &&
        calls.some(call => call.name !== 'getKpiPerformance')) {
        return [{ name: 'handleUnsupportedRequest', args: { reason: 'unsupportedUnit' } }];
    }
    for (const call of calls) validateOperation(call, now);
    if (previous && calls.length === 1) {
        const merged = mergeFollowUp(previous, calls[0]!, question);
        if (merged !== calls[0]) validateOperation(merged, now);
        calls[0] = merged;
    }
    const conflict = inconsistentField(question, calls, previous, now);
    return conflict ? [clarification(conflict, calls)] : calls;
}

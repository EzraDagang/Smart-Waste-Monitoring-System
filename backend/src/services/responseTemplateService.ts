import type { AnalyticalCall } from '../config/analyticalTools.js';
import type {
    Analysis, AssistantReply, Calculation, DisplayRow, Presentation, QueryOutcome, ResultOf,
} from '../types/aiAssistant.js';
import type { Aggregation, calculateChange, Measure } from '../utils/analyticalCalculations.js';
import type { Threshold } from '../utils/wasteFilters.js';
import { wasteMetrics, resolveWasteMetric } from '../utils/wasteMetricRegistry.js';
import { requestedStatistic } from '../utils/unsupportedAnalysis.js';

type Summary = ResultOf<'getWasteSummary'>;
type Change = ReturnType<typeof calculateChange>;
type Scope = Pick<Summary, 'period'> & {
    filters: { collectionArea?: string | null | undefined; disposalMethod?: string | null | undefined;
        dataResource?: string | undefined };
};
type Coverage = Scope & { coverage?: {
    observedMonths: string[];
    requestedMonthCount: number;
    excludedUnlabelledRecords?: number;
    unassignedRecords?: number;
} };

const groups = {
    collectionArea: 'collection area', dataResource: 'data source', disposalMethod: 'disposal method',
    day: 'day', month: 'month', quarter: 'quarter', year: 'year', submission: 'submission',
};
const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

function quantity(value: number, unit: string) {
    const label = unit === 'submissions' && Math.abs(value) === 1 ? 'submission' : unit;
    // A small non-zero change must never read as an increase or decrease of zero.
    const amount = Math.abs(value) > 0 && Math.abs(value) < 0.005
        ? value.toPrecision(2) : numbers.format(value);
    return amount + (label === '%' ? '%' : ' ' + label);
}

function count(value: number, noun: string) {
    return numbers.format(value) + ' ' + noun + (value === 1 ? '' : 's');
}

function scopeLabel({ period, filters }: Scope) {
    return [filters.collectionArea, filters.dataResource, filters.disposalMethod,
        period.startDate + ' to ' + period.endDate].filter(Boolean).join(', ');
}

function subject(data: Pick<Summary, 'metric' | 'aggregation'>) {
    const { aggregation } = data;
    if (aggregation.method === 'count') return 'Approved submission count';
    const metric = wasteMetrics[data.metric].name.toLowerCase();
    if (!('per' in aggregation)) return 'Total ' + metric;
    const method = { average: 'Average', min: 'Minimum', max: 'Maximum' }[aggregation.method];
    return `${method} ${metric} per ${groups[aggregation.per]}`;
}

function coverageWarnings({ period, coverage }: Coverage, prefix = '') {
    const warnings = [];
    if (period.startDate > period.today) warnings.push('The reporting period has not started.');
    else if (period.endDate >= period.today) warnings.push(`The reporting period is still in progress as of ${period.today}.`);
    if (coverage) {
        const { observedMonths, requestedMonthCount, excludedUnlabelledRecords, unassignedRecords } = coverage;
        if (observedMonths.length < requestedMonthCount) {
            warnings.push(`Records cover ${observedMonths.length} of ${count(requestedMonthCount, 'requested month')}. Missing months are not zero.`);
        }
        if (excludedUnlabelledRecords) warnings.push(`Excluded ${count(excludedUnlabelledRecords, 'unlabelled submission')}.`);
        if (unassignedRecords) warnings.push(`The denominator includes ${count(unassignedRecords, 'unassigned submission')}.`);
    }
    return warnings.map(warning => prefix + warning);
}

function pairedWarnings(data: { baseline: Coverage; comparison: Coverage }) {
    return [...coverageWarnings(data.baseline, 'Baseline — '), ...coverageWarnings(data.comparison, 'Comparison — ')];
}

function present(message: string, warnings: string[], type: Presentation['visualisation']['type'],
    unit: string, rows: DisplayRow[], calculationDetails: Calculation[] = []): Presentation {
    return { message, warnings, visualisation: { type, unit, rows }, calculationDetails };
}

function missing(label: string, data: Scope & { unit: string }, warnings: string[]) {
    return present(`No matching approved data for ${label} (${scopeLabel(data)}).`, warnings, 'NONE', data.unit, []);
}

function measureCalculation(label: string, measure: Measure, aggregation: Aggregation, unit: string): Calculation {
    const { numerator, denominator, scale, value, recordCount } = measure;
    if (aggregation.method === 'count') {
        return { label, formula: 'recordCount', inputs: { recordCount }, result: value, unit };
    }
    return aggregation.method === 'average'
        ? { label, formula: 'totalHundredths / sampleCount / scale',
            inputs: { totalHundredths: numerator, sampleCount: denominator, scale }, result: value, unit }
        : { label, formula: 'hundredths / scale', inputs: { hundredths: numerator, scale }, result: value, unit };
}

function changeCalculations(label: string, baseline: number | null, comparison: number | null,
    change: Change | null, unit: string): Calculation[] {
    const inputs = { baseline, comparison };
    return [
        { label, formula: 'comparison - baseline', inputs, result: change?.absoluteChange ?? null, unit },
        { label, formula: '(comparison - baseline) / baseline × 100', inputs, result: change?.percentageChange ?? null, unit: '%' },
    ];
}

function describeChange(change: Change, unit: string, chronological: boolean) {
    const upward = change.direction === 'INCREASE';
    const amount = quantity(Math.abs(change.absoluteChange), unit);
    const difference = change.direction === 'UNCHANGED' ? 'The value was unchanged'
        : chronological ? `This was ${upward ? 'an increase' : 'a decrease'} of ${amount}`
            : `The comparison was ${amount} ${upward ? 'higher' : 'lower'} than the baseline`;
    return change.percentageChange === null
        ? difference + '. Percentage change is unavailable because the baseline was zero.'
        : `${difference} (${quantity(Math.abs(change.percentageChange), '%')} relative to the baseline).`;
}

function summary(data: Summary) {
    const label = subject(data);
    const warnings = coverageWarnings(data);
    if (!data.result) return missing(label, data, warnings);
    const { value, recordCount, sampleCount } = data.result;
    const basis = data.aggregation.method === 'average'
        ? ` across ${count(sampleCount, 'observed ' + groups[data.aggregation.per])}` : '';
    return present(`${label} (${scopeLabel(data)}) was ${quantity(value, data.unit)}${basis}.`,
        warnings, 'CARD', data.unit, [{ label, value, recordCount }],
        [measureCalculation(label, data.result, data.aggregation, data.unit)]);
}

function comparison(data: ResultOf<'compareWaste'>) {
    const { baseline, comparison, change, unit } = data;
    const rows = [baseline, comparison].map(side => ({
        label: `${subject(side)} (${scopeLabel(side)})`, value: side.result?.value ?? null, recordCount: side.recordCount,
    }));
    const evidence = rows.map(({ label, value }, i) =>
        `${i ? 'Comparison' : 'Baseline'} — ${label} was ${value === null ? 'unavailable' : quantity(value, unit)}.`);
    const conclusion = change ? describeChange(change, unit, data.dimension === 'period')
        : 'Change is unavailable because at least one side has no matching approved data.';
    return present([...evidence, conclusion].join(' '), pairedWarnings(data), change ? 'BAR' : 'TABLE', unit, rows,
        changeCalculations('Change', baseline.result?.value ?? null, comparison.result?.value ?? null, change, unit));
}

function ranking(data: ResultOf<'rankWaste'>) {
    const warnings = coverageWarnings(data);
    const label = `${subject(data)} by ${groups[data.groupBy]}`;
    const first = data.entries[0];
    if (!first) return missing(label, data, warnings);
    const leaders = data.entries.filter(row => row.rank === 1);
    const order = data.sortOrder === 'DESC' ? 'highest' : 'lowest';
    const tied = leaders.length <= 3
        ? new Intl.ListFormat('en').format(leaders.map(row => row.key)) : count(leaders.length, 'group');
    const lead = leaders.length > 1 ? `${tied} tied for the` : `${first.key} recorded the`;
    const message = `${label} (${scopeLabel(data)}). ${lead} ${order} value at ${quantity(first.value, data.unit)}.`;
    if (data.entries.some((row, i) => row.rank !== i + 1)) {
        warnings.push('Ties share a rank and skip subsequent places. All ties at the cutoff are included.');
    }
    return present(message, warnings, 'BAR', data.unit,
        data.entries.map(({ key, rank, value, recordCount }) => ({ label: key, rank, value, recordCount })),
        data.entries.map(row => measureCalculation(row.key, row, data.aggregation, data.unit)));
}

function trend(data: ResultOf<'getWasteTrend'>) {
    const { overall, points, unit } = data;
    const warnings = coverageWarnings(data);
    const label = `${subject(data)} by ${groups[data.interval]}`;
    if (data.status === 'NO_DATA') return missing(label, data, warnings);
    if (points.some(point => point.partial)) warnings.push('Partial intervals are excluded from changes and extremes.');
    if (points.some(point => point.change?.percentageChange === null)) {
        warnings.push('Percentage changes from a zero baseline are unavailable.');
    }
    const calculations: Calculation[] = [];
    const rows = points.map(({ key, partial, result, change }, i) => {
        if (change) calculations.push(...changeCalculations(key, points[i - 1]?.result?.value ?? null,
            result?.value ?? null, change, unit));
        return { label: key, partial, value: result?.value ?? null, recordCount: result?.recordCount ?? 0,
            absoluteChange: change?.absoluteChange ?? null, percentageChange: change?.percentageChange ?? null };
    });
    let description = 'Fewer than two comparable intervals have recorded data.';
    if (overall) {
        const valueFor = (key: string) => rows.find(row => row.label === key)?.value ?? null;
        const range = `${overall.baseline} to ${overall.comparison}`;
        calculations.push(...changeCalculations(range, valueFor(overall.baseline), valueFor(overall.comparison), overall, unit));
        description = `${range} — ${describeChange(overall, unit, true)}`;
    }
    return present(`${label} (${scopeLabel(data)}). ${description}`, warnings, 'LINE', unit, rows, calculations);
}

function distribution(data: ResultOf<'getWasteDistribution' | 'getWasteComposition'>) {
    const { denominator, unit } = data;
    const warnings = coverageWarnings(data);
    const composition = 'metrics' in data;
    const label = composition ? 'Selected waste categories' : `${subject(data)} by ${groups[data.groupBy]}`;
    if (denominator === null) return missing(label, data, warnings);
    if (denominator === 0) warnings.push('Percentage shares are unavailable because the recorded total was zero.');
    const rows = data.entries.map(({ key, value, percentage }) => ({
        label: key === null ? 'Unassigned' : composition ? wasteMetrics[resolveWasteMetric(key)].name : key,
        value, percentage,
    }));
    const calculations = rows.map(({ label, value, percentage }) => ({
        label, formula: 'value / denominator × 100', inputs: { value, denominator }, result: percentage, unit: '%',
    }));
    const shares = rows.slice(0, 3).map(row => `${row.label} accounted for ${quantity(row.value, unit)}` +
        (row.percentage === null ? '.' : ` (${quantity(row.percentage, '%')}).`));
    const more = rows.length > 3 ? ' See the table for all groups.' : '';
    return present(`${label} (${scopeLabel(data)}) totalled ${quantity(denominator, unit)}. ${shares.join(' ')}${more}`,
        warnings, 'BAR', unit, rows, calculations);
}

function condition(threshold: Threshold, unit: string) {
    // Preserve the exact boundary even for thresholds finer than the display precision.
    const bound = (value: number) => value + (unit === '%' ? '%' : ' ' + (unit === 'submissions' && value === 1 ? 'submission' : unit));
    if (threshold.operator === 'between') return `between ${bound(threshold.value)} and ${bound(threshold.upper)} inclusive`;
    const operators = { gt: 'above', gte: 'at least', lt: 'below', lte: 'at most', eq: 'equal to' };
    return operators[threshold.operator] + ' ' + bound(threshold.value);
}

function threshold(data: ResultOf<'filterWasteByThreshold'>) {
    if (data.applyTo === 'percentageChange') {
        const { baseline, comparison, entries, comparableCount, zeroBaselineCount, unpairedCount } = data;
        const warnings = pairedWarnings(data);
        if (zeroBaselineCount) warnings.push(`Excluded ${count(zeroBaselineCount, 'group')} with a zero baseline.`);
        if (unpairedCount) warnings.push(`Excluded ${count(unpairedCount, 'group')} with data on only one side.`);
        const label = `${subject(comparison)} by ${groups[data.groupBy]} (baseline ${scopeLabel(baseline)}, comparison ${scopeLabel(comparison)})`;
        const criterion = condition(data.threshold, '%');
        const message = comparableCount
            ? `${entries.length} of ${count(comparableCount, 'comparable group')} had a change ${criterion}.`
            : `No comparable groups were available to check for a change ${criterion}.`;
        return present(`${label}. ${message}`, warnings, 'TABLE', '%',
            entries.map(row => ({ label: row.key, value: row.percentageChange, comparisonUnit: comparison.unit, baseline: row.baseline.value,
                comparison: row.comparison.value, absoluteChange: row.absoluteChange })),
            entries.flatMap(row => changeCalculations(row.key, row.baseline.value, row.comparison.value, row, comparison.unit)));
    }
    const warnings = coverageWarnings(data);
    const criterion = condition(data.threshold, data.unit);
    const label = data.applyTo === 'submission' ? wasteMetrics[data.metric].name + ' per submission'
        : `${subject(data)} by ${groups[data.groupBy]}`;
    if (data.status === 'NO_DATA') return missing(label, data, warnings);
    if (data.applyTo === 'submission') {
        if (data.truncated) warnings.push(`Showing the first ${data.entries.length} of ${data.matchedCount} matches.`);
        const message = `${data.matchedCount} of ${count(data.recordCount, 'submission')} met the condition.`;
        return present(`${label} ${criterion} (${scopeLabel(data)}). ${message}`, warnings, 'TABLE', data.unit,
            data.entries.map(row => ({ label: row.date + ' · ' + (row.collectionArea ?? 'Unassigned'), value: row.value })));
    }
    const message = `${data.entries.length} of ${count(data.groupCount, 'group')} met the condition.`;
    return present(`${label} ${criterion} (${scopeLabel(data)}). ${message}`, warnings, 'TABLE', data.unit,
        data.entries.map(row => ({ label: row.key, value: row.value, recordCount: row.recordCount })),
        data.entries.map(row => measureCalculation(row.key, row, data.aggregation, data.unit)));
}

function kpi(data: ResultOf<'getKpiPerformance'>) {
    const { latest, unit, targetValue: target } = data;
    const warnings = [...coverageWarnings(data),
        'Cumulative history uses the current KPI definition and target. Earlier revisions are unavailable.'];
    if (!latest) return missing(data.title, data, warnings);
    const gap = latest.differenceFromTarget;
    const difference = gap === 0 ? 'exactly on target' : `${quantity(Math.abs(gap), unit)} ${gap > 0 ? 'above' : 'below'} target`;
    const message = `${data.title} (${scopeLabel(data)}) reached ${quantity(latest.value, unit)} on ${latest.date}, ` +
        `${difference} (target ${quantity(target, unit)}).`;
    return present(message, warnings, 'LINE', unit,
        data.entries.map(({ date, value, achieved }) => ({ label: date, value, target, achieved })),
        data.entries.map(({ date, value, differenceFromTarget }) => ({
            label: date, formula: 'value - target', inputs: { value, target }, result: differenceFromTarget, unit,
        })));
}

function presentAnalysis(analysis: Analysis): Presentation {
    switch (analysis.name) {
        case 'getWasteSummary': return summary(analysis.result);
        case 'compareWaste': return comparison(analysis.result);
        case 'rankWaste': return ranking(analysis.result);
        case 'getWasteTrend': return trend(analysis.result);
        case 'getWasteDistribution':
        case 'getWasteComposition': return distribution(analysis.result);
        case 'filterWasteByThreshold': return threshold(analysis.result);
        case 'getKpiPerformance': return kpi(analysis.result);
    }
}

type Field = Extract<AnalyticalCall, { name: 'requestClarification' }>['args']['fields'][number];
const prompts: Record<Field, string> = {
    metric: 'Which waste category should I use?', period: 'Which reporting period should I use?',
    baselinePeriod: 'Which period is the baseline?', comparisonPeriod: 'Which period should I compare with the baseline?',
    collectionArea: 'Which collection area do you mean?', aggregation: 'Do you want a total, count, average, minimum or maximum?',
    per: 'Should I calculate per submission, per time interval or per group?', groupBy: 'How should I group the records?',
    interval: 'Should I use months, quarters or years?', limit: 'How many ranks should I show (1 to 100)?',
    threshold: 'Which condition and threshold should I apply?', title: 'What is the exact configured KPI title?',
    unit: 'Which measurement unit do you mean?', intent: 'What would you like to measure or compare?',
};

const unsupported = {
    causal: 'Waste records alone cannot establish causes. I can compare recorded values across periods or collection areas.',
    forecast: 'I cannot forecast waste. I can show trends for recorded periods.',
    recommendation: 'I cannot recommend actions. I can rank collection areas by recorded waste.',
    external: 'I can only analyse approved waste records. Try asking for a recorded total.',
    modification: 'I cannot change records. I can summarise approved submissions.',
    unsupportedUnit: 'Please ask for waste weights in kilograms or for submission counts.',
    unsupportedAnalysis: 'I can’t perform that analysis yet. You can ask for a waste total, a comparison or a monthly trend.',
    tooComplex: 'I can run up to three analyses per question. Please split this request into smaller questions.',
    outOfScope: 'I can describe approved waste records and configured KPIs. Try asking for a total or comparison.',
};

function unavailableAnalysis(question: string) {
    const statistic = requestedStatistic(question);
    if (!statistic) return unsupported.unsupportedAnalysis;
    if (statistic === 'correlation') {
        return 'I can’t calculate correlation. You can ask for a monthly trend for each waste category to see how they changed over time.';
    }
    const name = statistic.endsWith('s') ? statistic : 'the ' + statistic;
    return 'I can’t calculate ' + name + '. You can ask for the average, minimum or maximum per submission or per month.';
}

export function buildAssistantReply(outcome: QueryOutcome, question = ''): AssistantReply {
    const common = { success: true, generatedAt: new Date().toISOString() } as const;
    switch (outcome.status) {
        case 'CLARIFICATION_REQUIRED': {
            const fields = new Set<Field>(outcome.call.args.fields);
            const questions: string[] = [];
            if (fields.has('baselinePeriod') && fields.has('comparisonPeriod')) {
                fields.delete('baselinePeriod');
                fields.delete('comparisonPeriod');
                fields.delete('period');
                questions.push(fields.delete('metric')
                    ? 'Which waste category would you like to compare, and between which two reporting periods?'
                    : 'Which two reporting periods would you like to compare?');
            } else if (fields.has('period') && fields.has('metric')) {
                fields.delete('metric');
                fields.delete('period');
                questions.push('Which waste category and reporting period should I use?');
            }
            for (const field of fields) questions.push(prompts[field]);
            if (outcome.matches?.length) questions.push(outcome.matches.join(' or ') + '?');
            return { ...common, ...outcome, message: questions.join(' ') };
        }
        case 'UNSUPPORTED': {
            const { reason } = outcome.call.args;
            const message = reason === 'unsupportedAnalysis' ? unavailableAnalysis(question) : unsupported[reason];
            return { ...common, ...outcome, message };
        }
        default: {
            const analyses = outcome.analyses.map(analysis => ({ ...analysis, ...presentAnalysis(analysis) }));
            return { ...common, ...outcome, analyses, message: analyses.map(item => item.message).join('\n') };
        }
    }
}

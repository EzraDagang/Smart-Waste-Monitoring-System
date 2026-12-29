import { parseToolCall } from '../config/analyticalTools.js';
import type { AnalyticalCall, FilterEdit } from '../config/analyticalTools.js';
import { ApplicationError } from '../utils/applicationError.js';
import { logService, LogLevels } from '../utils/logger.js';
import { reportingDate } from '../utils/reportingPeriodResolver.js';
import { correctFilters, validateInterpretation, validateSavedAnalysis } from '../validators/analyticalQueryValidator.js';
import { interpretQuestion } from './llmService.js';
import type { StaffSession, WasteDataQuery } from './wasteAnalyticsService.js';
import {
    compareWaste, filterWasteByThreshold, getKpiPerformance, getWasteComposition, getWasteDistribution,
    getWasteSummary, getWasteTrend, rankWaste, requireStaff,
} from './wasteAnalyticsService.js';

type AnalysisCall = Exclude<AnalyticalCall, { name: 'requestClarification' | 'handleUnsupportedRequest' }>;
type Filters = Extract<AnalysisCall, { name: 'getWasteComposition' }>['args']['scope'];

// Omit absent filters instead of passing undefined properties to the strict data service.
function filters(input: Filters) {
    return {
        period: input.period,
        ...(input.collectionArea && { collectionArea: input.collectionArea }),
        ...(input.dataResource && { dataResource: input.dataResource }),
        ...(input.disposalMethod && { disposalMethod: input.disposalMethod }),
    };
}

function scope(input: Filters & { metric: string }): Omit<WasteDataQuery, 'groupBy'> {
    return { metric: input.metric, ...filters(input) };
}

// Dispatch explicitly. Provider data can neither select an arbitrary method nor supply the session.
async function execute(session: StaffSession, call: AnalysisCall) {
    switch (call.name) {
        case 'getWasteSummary':
            return { ...call, result: await getWasteSummary(session, scope(call.args.scope), call.args.aggregation) };
        case 'compareWaste': {
            const { baseline, comparison, aggregation } = call.args;
            return { ...call, result: await compareWaste(session, scope(baseline), scope(comparison), aggregation) };
        }
        case 'rankWaste': {
            const { scope: source, ...options } = call.args;
            return { ...call, result: await rankWaste(session, scope(source), options) };
        }
        case 'getWasteTrend': {
            const { interval, aggregation } = call.args;
            return { ...call, result: await getWasteTrend(session, scope(call.args.scope), interval, aggregation) };
        }
        case 'getWasteDistribution':
            return { ...call, result: await getWasteDistribution(session, scope(call.args.scope), call.args.groupBy) };
        case 'getWasteComposition':
            return { ...call, result: await getWasteComposition(session, filters(call.args.scope), call.args.categories) };
        case 'filterWasteByThreshold':
            return { ...call, result: await filterWasteByThreshold(session, scope(call.args.scope), call.args.options) };
        case 'getKpiPerformance':
            return { ...call, result: await getKpiPerformance(session, call.args.title, call.args.period) };
    }
}

// The optional preceding call belongs to the authenticated conversation. Only its schema-checked
// parameters are forwarded, never its result, message history or session.
export async function interpretAnalysis(session: StaffSession, question: string, previous?: AnalyticalCall) {
    requireStaff(session);
    if (typeof question !== 'string' || !question.trim() || question.length > 2000) {
        throw new ApplicationError('VALIDATION_ERROR', 'Enter a question of up to 2,000 characters.', 400);
    }
    const now = new Date();
    const context = previous ? parseToolCall(previous.name, previous.args) : undefined;
    const { model, calls } = await interpretQuestion({
        question: question.trim(), today: reportingDate(now), ...(context && { previous: context }),
    });
    try {
        return { model, calls: validateInterpretation(calls, question, context, now) };
    } catch (error) {
        if (error instanceof ApplicationError && error.errorType === 'INVALID_TOOL_CALL') {
            logService('aiAssistantService', 'interpretAnalysis', LogLevels.WARN, 'Rejected Gemini tool call',
                { category: 'invalid_tool_call' });
        }
        throw error;
    }
}

export async function runAssistantQuery(session: StaffSession, question: string, previous?: AnalyticalCall) {
    const { model, calls } = await interpretAnalysis(session, question, previous);
    return dispatch(session, model, calls);
}

export async function rerunAssistantQuery(session: StaffSession, snapshot: unknown, edit?: FilterEdit) {
    requireStaff(session);
    const { model, calls } = validateSavedAnalysis(snapshot);
    if (edit) return dispatch(session, model, [correctFilters(calls[edit.index], edit)]);
    return dispatch(session, model, calls);
}

async function dispatch(session: StaffSession, model: string, calls: AnalyticalCall[]) {
    const analyses = [];
    for (const call of calls) {
        if (call.name === 'requestClarification') return { status: 'CLARIFICATION_REQUIRED', model, call } as const;
        if (call.name === 'handleUnsupportedRequest') return { status: 'UNSUPPORTED', model, call } as const;
        try {
            analyses.push(await execute(session, call));
        } catch (error) {
            if (error instanceof ApplicationError && error.errorType === 'CLARIFICATION_REQUIRED') {
                const field = call.name === 'getKpiPerformance' ? 'title' : 'collectionArea';
                return {
                    status: 'CLARIFICATION_REQUIRED', model, call: { name: 'requestClarification', args: { fields: [field] } },
                    pending: call, matches: error.details?.matches as string[] | undefined,
                } as const;
            }
            throw error;
        }
    }
    const status = analyses.every(analysis => analysis.result.status === 'NO_DATA') ? 'NO_DATA' : 'SUCCESS';
    return { status, model, analyses } as const;
}

import { parseToolCall, type AnalyticalCall, type FilterEdit } from '../config/analyticalTools.js';
import type { AssistantReply, SavedAssistantReply } from '../types/aiAssistant.js';
import { runAssistantQuery, rerunAssistantQuery } from './aiAssistantService.js';
import { appendTurn, loadContext, loadRerun, type ConversationState } from './conversationStore.js';
import { buildAssistantReply } from './responseTemplateService.js';
import type { StaffSession } from './wasteAnalyticsService.js';

// Keep exactly one validated call. Never carry result rows, presentation fields,
// past questions, credentials or message IDs into the next model request.
function nextContext(reply: AssistantReply, prior: AnalyticalCall | null): AnalyticalCall | null {
    if (reply.status === 'UNSUPPORTED') return prior;
    if (reply.status === 'CLARIFICATION_REQUIRED') {
        const pending = reply.pending ?? reply.call;
        return parseToolCall(pending.name, pending.args);
    }
    const last = reply.analyses.findLast(item => item.result.status === 'SUCCESS') ?? reply.analyses.at(-1);
    return last ? parseToolCall(last.name, last.args) : prior;
}

async function save(session: StaffSession, state: ConversationState | undefined, question: string,
    reply: AssistantReply, rerunOf?: string): Promise<SavedAssistantReply> {
    const context = nextContext(reply, state?.context ?? null);
    const saved = await appendTurn(session, state, question, reply, context, rerunOf);
    return { ...reply, ...saved };
}

export async function askInConversation(session: StaffSession, question: string, conversationId?: string) {
    const state = conversationId ? await loadContext(session, conversationId) : undefined;
    const outcome = await runAssistantQuery(session, question, state?.context ?? undefined);
    return save(session, state, question, buildAssistantReply(outcome, question));
}

export async function rerunInConversation(session: StaffSession, conversationId: string, messageId: string, edit?: FilterEdit) {
    const state = await loadContext(session, conversationId);
    const original = await loadRerun(session, conversationId, messageId);
    const outcome = await rerunAssistantQuery(session, original.reply, edit);
    const reply = buildAssistantReply(outcome);
    if (edit) reply.edited = true;
    return save(session, state, original.question, reply, messageId);
}

import { apiFetch, ApiError } from './apiFetch';
import type { ConversationList, FilterEdit, History, SavedReply } from '../types/assistant';

const base = '/ai-assistant';
const conversations = base + '/conversations';
const messages = (id: string) => conversations + '/' + encodeURIComponent(id) + '/messages';

export const assistant = {
    list(offset: number, signal: AbortSignal): Promise<ConversationList> {
        return apiFetch(conversations + '?offset=' + offset, { signal });
    },
    history(id: string, before: number | null, signal: AbortSignal): Promise<History> {
        return apiFetch(messages(id) + '?limit=10' + (before ? '&beforeTurn=' + before : ''), { signal });
    },
    ask(question: string, conversationId?: string): Promise<SavedReply> {
        return apiFetch(base + '/query', { method: 'POST', body: JSON.stringify({ question, conversationId }) });
    },
    rerun(conversationId: string, messageId: string, edit?: FilterEdit): Promise<SavedReply> {
        return apiFetch(messages(conversationId) + '/' + encodeURIComponent(messageId) + '/rerun',
            { method: 'POST', body: JSON.stringify({ edit }) });
    },
};

export function assistantError(error: unknown) {
    return error instanceof ApiError ? error.message : 'Could not reach the assistant. Check your connection and try again.';
}

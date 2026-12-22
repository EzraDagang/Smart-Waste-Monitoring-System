import type { Request, Response } from 'express';
import { z } from 'zod';
import { filterEdit } from '../config/analyticalTools.js';
import { withAssistantLimit } from '../middleware/assistantRequestGuard.js';
import { askInConversation, rerunInConversation } from '../services/conversationService.js';
import { conversationHistory, listConversations } from '../services/conversationStore.js';
import type { AssistantResponse } from '../types/aiAssistant.js';
import { ApplicationError } from '../utils/applicationError.js';

const queryBody = z.strictObject({
    question: z.string().max(2000).trim().min(1).refine(value => !value.includes('\0')),
    conversationId: z.uuid().optional(),
});
const page = z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(0).max(2147483647));
const limit = page.pipe(z.int().min(1).max(50)).default(20);
const listQuery = z.strictObject({ offset: page.default(0), limit });
const historyQuery = z.strictObject({ beforeTurn: page.pipe(z.int().positive()).optional(), limit });
const conversationParams = z.strictObject({ conversationId: z.uuid() });
const rerunParams = conversationParams.extend({ messageId: z.uuid() });
const rerunBody = z.strictObject({ edit: filterEdit.optional() });

function session(req: Request) {
    const { user, userRole } = req;
    if (!user?.id || !userRole) throw new ApplicationError('UNAUTHORIZED', 'Sign in to use the assistant.', 401);
    return { user, userRole };
}

function invalidHistoryRequest(): never {
    throw new ApplicationError('INVALID_HISTORY_REQUEST', 'Check the conversation, message and pagination parameters.', 400);
}

export async function queryAssistant(req: Request, res: Response<AssistantResponse>) {
    const parsed = queryBody.safeParse(req.body);
    if (!parsed.success || Object.keys(req.query).length) {
        throw new ApplicationError('INVALID_QUESTION', 'Send a question of up to 2,000 characters and an optional conversation ID.', 400);
    }
    const staff = session(req);
    const { question, conversationId } = parsed.data;
    res.json(await withAssistantLimit(staff.user.id, () => askInConversation(staff, question, conversationId)));
}

export async function conversations(req: Request, res: Response) {
    const query = listQuery.safeParse(req.query);
    if (!query.success) return invalidHistoryRequest();
    res.json({ success: true, ...await listConversations(session(req), query.data.offset, query.data.limit) });
}

export async function history(req: Request, res: Response) {
    const params = conversationParams.safeParse(req.params);
    const query = historyQuery.safeParse(req.query);
    if (!params.success || !query.success) return invalidHistoryRequest();
    const { beforeTurn, limit } = query.data;
    res.json({ success: true, ...await conversationHistory(session(req), params.data.conversationId, beforeTurn, limit) });
}

export async function rerun(req: Request, res: Response<AssistantResponse>) {
    const params = rerunParams.safeParse(req.params);
    const body = rerunBody.safeParse(req.body ?? {});
    if (!params.success || Object.keys(req.query).length || !body.success) {
        return invalidHistoryRequest();
    }
    const staff = session(req);
    const { conversationId, messageId } = params.data;
    res.json(await withAssistantLimit(staff.user.id, () => rerunInConversation(staff, conversationId, messageId, body.data.edit)));
}

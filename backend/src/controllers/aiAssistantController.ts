import type { Request, Response } from 'express';
import { z } from 'zod';
import { withAssistantLimit } from '../middleware/assistantRequestGuard.js';
import { runAssistantQuery } from '../services/aiAssistantService.js';
import { buildAssistantReply } from '../services/responseTemplateService.js';
import type { AssistantResponse } from '../types/aiAssistant.js';
import { ApplicationError } from '../utils/applicationError.js';

const queryBody = z.strictObject({ question: z.string().max(2000).trim().min(1) });

export async function queryAssistant(req: Request, res: Response<AssistantResponse>) {
    const parsed = queryBody.safeParse(req.body);
    if (!parsed.success || Object.keys(req.query).length) {
        throw new ApplicationError('INVALID_QUESTION', 'Send only a question of up to 2,000 characters in the JSON body.', 400);
    }
    const { user, userRole } = req;
    if (!user?.id || !userRole) throw new ApplicationError('UNAUTHORIZED', 'Sign in to use the assistant.', 401);
    const outcome = await withAssistantLimit(user.id, () =>
        runAssistantQuery({ user, userRole }, parsed.data.question));
    res.json(buildAssistantReply(outcome));
}

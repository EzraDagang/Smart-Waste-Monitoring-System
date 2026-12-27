import express, { type ErrorRequestHandler } from 'express';
import { conversations, history, queryAssistant, rerun } from '../controllers/aiAssistantController.js';
import { isStaff } from '../middleware/authMiddleware.js';
import configService from '../services/configService.js';
import type { AssistantError } from '../types/aiAssistant.js';
import { ApplicationError } from '../utils/applicationError.js';

const router = express.Router();
router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!/^Bearer \S+$/i.test(req.headers.authorization ?? '')) {
        return next(new ApplicationError('UNAUTHORIZED', 'Sign in to use the assistant.', 401));
    }
    next();
}, isStaff, async (req, _res, next) => {
    try {
        const roles = await configService.getConfig('role_permissions');
        const allowed = Array.isArray(roles) && roles.some(role =>
            role?.value === req.userRole && Array.isArray(role.permissions) && role.permissions.includes('AI Assistant'));
        if (!allowed) throw new ApplicationError('PERMISSION_ERROR', 'AI Assistant access is required.', 403);
        next();
    } catch (error) {
        next(error);
    }
});

router.post('/query', express.json({ limit: '16kb', inflate: false }), queryAssistant);
router.get('/conversations', conversations);
router.get('/conversations/:conversationId/messages', history);
router.post('/conversations/:conversationId/messages/:messageId/rerun', express.json({ limit: '4kb', inflate: false }), rerun);

// Parser errors may contain the submitted body and database errors can include SQL.
// Never forward their messages or development-only details to the client.
function publicError(error: unknown): ApplicationError {
    if (error instanceof ApplicationError) {
        switch (error.errorType) {
            case 'UNAUTHORIZED': return new ApplicationError('UNAUTHORIZED', 'Sign in to use the assistant.', 401);
            case 'PERMISSION_ERROR':
            case 'FORBIDDEN': return new ApplicationError(error.errorType, 'AI Assistant access is required.', 403);
            case 'INVALID_QUESTION':
            case 'INVALID_HISTORY_REQUEST':
            case 'HISTORY_NOT_FOUND':
            case 'HISTORY_CONFLICT':
            case 'RERUN_UNAVAILABLE':
            case 'VALIDATION_ERROR':
            case 'UNKNOWN_COLLECTION_AREA':
            case 'NOT_FOUND':
            case 'INVALID_TOOL_CALL':
            case 'ASSISTANT_RATE_LIMIT':
            case 'LLM_RATE_LIMIT':
            case 'LLM_TIMEOUT':
            case 'LLM_UNAVAILABLE':
            case 'LLM_NOT_CONFIGURED':
                // These errors originate in the assistant's own validators and adapter.
                return error;
            case 'INVALID_KPI_DATE_RANGE':
            case 'INVALID_ANALYTICS_DATA':
                return new ApplicationError('INVALID_ANALYTICS_DATA', 'The recorded data or KPI configuration is incomplete or invalid.', 422);
        }
    }
    if (error instanceof Error) {
        if ('type' in error) {
            if (error.type === 'entity.too.large') return new ApplicationError('QUESTION_TOO_LARGE', 'The request body is too large.', 413);
            if (error.type === 'encoding.unsupported' || error.type === 'charset.unsupported') {
                return new ApplicationError('UNSUPPORTED_ENCODING', 'Use uncompressed UTF-8 JSON.', 415);
            }
            if (error.type === 'entity.parse.failed' || error.type === 'request.size.invalid') {
                return new ApplicationError('INVALID_QUESTION', 'Send a valid JSON object containing a question.', 400);
            }
        }
        const cause = error.cause ?? error;
        if (typeof cause === 'object' && 'code' in cause && ['57014', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'].includes(String(cause.code))) {
            return new ApplicationError('ASSISTANT_TIMEOUT', 'The analysis timed out. Please try again.', 504);
        }
    }
    return new ApplicationError('ASSISTANT_FAILED', 'Could not retrieve or analyse the requested data. Please try again later.', 500);
}

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const { statusCode, errorType, message } = publicError(error);
    const body: AssistantError = { success: false, status: 'ERROR', code: errorType, message };
    res.status(statusCode).json(body);
};
router.use(handleError);
export default router;

import type {ReportActor} from '../types/report.js';
import {ApplicationError} from '../utils/applicationError.js';

export function authorizeTemplateAccess(actor: ReportActor) {
    if (!actor?.id || !['admin','super_admin'].includes(actor.role))
        throw new ApplicationError('FORBIDDEN', 'Staff access required.', 403);
}

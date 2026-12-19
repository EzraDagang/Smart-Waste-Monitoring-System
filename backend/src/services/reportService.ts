import type {ReportActor, ReportGenerateInput} from '../types/report.js';
import * as repository from '../repositories/reportGenerationRepository.js';
import {ApplicationError} from '../utils/applicationError.js';
import {logService, LogLevels} from '../utils/logger.js';
import {getTemplate} from './reportTemplateService.js';
import {runReportGenerationJob} from './reportExecutionService.js';

export async function generateReport(input: ReportGenerateInput, actor: ReportActor, signal: AbortSignal) {
    await getTemplate(input.templateId, actor);
    const id = await repository.startGeneration(actor, input);
    try {
        const result = await runReportGenerationJob(input, actor, signal);
        await repository.completeGeneration(id, result.metadata);
        return result;
    } catch (error) {
        const code = error instanceof ApplicationError ? error.errorType : 'REPORT_FAILED';
        await repository.failGeneration(id, code).catch(() =>
            logService('reports', 'generateReport', LogLevels.ERROR, 'Failed to update generation ' + id));
        throw error;
    }
}

import {parentPort, workerData} from 'node:worker_threads';
import {isDeepStrictEqual} from 'node:util';
import {currentReportYear} from '../config/reportConfig.js';
import {renderReportCharts} from '../services/reportChartService.js';
import {buildReportDataset} from '../services/reportDataService.js';
import {patchReportTemplate, validateGeneratedDocument} from '../services/reportDocumentService.js';
import {loadTemplateForGeneration} from '../services/reportTemplateService.js';
import type {ReportActor, ReportDataset, ReportGenerateInput, ReportJob, ReportOutput} from '../types/report.js';
import {ApplicationError} from '../utils/applicationError.js';
import {buildReportFilename} from '../utils/reportFilename.js';
import {aggregateMonthlyMetrics, buildReportTableRows, calculateReportTotals} from '../utils/reportCalculations.js';
import {inspectTemplatePlaceholders, validateTemplateManifest} from '../validators/reportPlaceholderValidator.js';
import {validateTemplateArchive} from '../validators/reportTemplateValidator.js';

async function render(buffer: Buffer, dataset: ReportDataset) {
    const pkg = await validateTemplateArchive(buffer);
    const manifest = validateTemplateManifest(inspectTemplatePlaceholders(pkg));
    const charts = renderReportCharts(dataset, manifest);
    const output = await patchReportTemplate(pkg, dataset, charts, manifest);
    await validateGeneratedDocument(output, pkg, manifest);
    return {output, manifest};
}

export async function executeReportGeneration(input: ReportGenerateInput, actor: ReportActor): Promise<ReportOutput> {
    const {template, buffer} = await loadTemplateForGeneration(input.templateId, actor);
    const dataset = await buildReportDataset({year: input.year});
    const {output, manifest} = await render(buffer, dataset);
    if (!isDeepStrictEqual(manifest, template.manifest))
        throw new ApplicationError('TEMPLATE_MISMATCH', 'Stored template manifest is inconsistent.', 409);
    return {
        buffer: output, filename: buildReportFilename(input.year),
        metadata: {sha256: template.sha256, generator: template.generator, contract: template.contract,
            count: dataset.count, fetchedAt: dataset.fetchedAt, bytes: output.length},
    };
}

async function execute(job: ReportJob) {
    if (job.kind === 'generate') return executeReportGeneration(job.input, job.actor);
    // Prove this revision actually renders before making it the new default.
    const months = aggregateMonthlyMetrics([]);
    const {manifest} = await render(Buffer.from(job.buffer), {year: currentReportYear(), count: 0,
        fetchedAt: new Date().toISOString(), months, totals: calculateReportTotals(months), rows: buildReportTableRows(months)});
    return manifest;
}

if (parentPort) {
    execute(workerData).then(result => parentPort!.postMessage({result})).catch(error => {
        const safe = error instanceof ApplicationError
            ? {code: error.errorType, status: error.statusCode, message: error.message}
            : {code: 'REPORT_FAILED', status: 500, message: 'Could not process the Annual Report.'};
        parentPort!.postMessage({error: safe});
    });
}

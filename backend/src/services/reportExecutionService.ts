import {Worker} from 'node:worker_threads';
import {reportConfig} from '../config/reportConfig.js';
import type {ReportActor, ReportGenerateInput, ReportJob, ReportOutput, TemplateManifest} from '../types/report.js';
import {ApplicationError} from '../utils/applicationError.js';

function startWorker(job: ReportJob) {
    const options = {workerData: job, resourceLimits: {maxOldGenerationSizeMb: reportConfig.heapMb}};
    const moduleUrl = new URL('../workers/reportGenerationWorker.js', import.meta.url);
    if (import.meta.url.endsWith('.ts')) {
        moduleUrl.pathname = moduleUrl.pathname.replace(/\.js$/, '.ts');
        return new Worker("require('tsx/esm/api').tsImport(" + JSON.stringify(moduleUrl.href) + ", " +
            JSON.stringify(import.meta.url) + ")", {...options, eval: true, execArgv: []});
    }
    return new Worker(moduleUrl, options);
}

async function run<T>(job: ReportJob, signal: AbortSignal): Promise<T> {
    signal.throwIfAborted();
    const worker = startWorker(job);
    const failed = new ApplicationError('REPORT_FAILED', 'Could not process this Annual Report.');
    const controller = AbortSignal.any([signal, AbortSignal.timeout(reportConfig.deadlineMs)]);
    let onAbort: () => void;
    try {
        return await new Promise<T>((resolve, reject) => {
            onAbort = () => reject(signal.aborted
                ? new ApplicationError('REPORT_CANCELLED', 'Request cancelled.', 499)
                : new ApplicationError('REPORT_TIMEOUT', 'Report processing timed out.', 504));
            controller.addEventListener('abort', onAbort, {once: true});
            if (controller.aborted) onAbort();
            worker.once('message', ({result, error}) => {
                if (error) reject(new ApplicationError(error.code, error.message, error.status));
                else resolve(result);
            });
            worker.once('error', () => reject(failed));
            worker.once('exit', () => reject(failed));
        });
    } finally {
        controller.removeEventListener('abort', onAbort!);
        await worker.terminate();
    }
}

export function inspectReportJob(buffer: Buffer, signal: AbortSignal) {
    return run<TemplateManifest>({kind: 'inspect', buffer}, signal);
}

export async function runReportGenerationJob(input: ReportGenerateInput, actor: ReportActor, signal: AbortSignal) {
    const result = await run<ReportOutput>({kind: 'generate', input, actor}, signal);
    if (!result.buffer.length || result.buffer.length > reportConfig.outputBytes)
        throw new ApplicationError('REPORT_OUTPUT_SIZE', 'Report exceeds the file size limit.', 422);
    return {...result, buffer: Buffer.from(result.buffer)};
}

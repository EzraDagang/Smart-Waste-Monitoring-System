import {randomUUID} from 'node:crypto';
import {reportConfig as config} from '../config/reportConfig.js';
import {graphs} from '../config/reportPlaceholderCatalog.js';
import type {ReportActor, TemplateMetadata} from '../types/report.js';
import * as repository from '../repositories/reportTemplateRepository.js';
import {ApplicationError} from '../utils/applicationError.js';
import {LogLevels, logService} from '../utils/logger.js';
import {hashTemplate} from '../utils/reportTemplateHash.js';
import {buildReportFilename} from '../utils/reportFilename.js';
import {validateReportTemplateId, validateTemplateFilename, validateTemplateUploadMetadata} from '../validators/reportRequestValidator.js';
import {authorizeTemplateAccess} from './reportAccessService.js';
import {inspectReportJob} from './reportExecutionService.js';
import * as storage from './reportStorageService.js';

function publicTemplate({id, name, originalFilename, manifest}: TemplateMetadata) {
    return {id, name, originalFilename, manifest, graphs: graphs.filter(graph => manifest.graphs.includes(graph.id))
        .map(({id, label}) => ({id, label}))};
}

export async function listTemplates(actor: ReportActor) {
    authorizeTemplateAccess(actor);
    return repository.listTemplates();
}

async function getRevision(id: string, actor: ReportActor) {
    authorizeTemplateAccess(actor);
    const template = await repository.getTemplate(validateReportTemplateId(id));
    if (template.contract !== config.contract || template.generator !== config.generator)
        throw new ApplicationError('TEMPLATE_VERSION', 'This template version needs to be updated.', 409);
    return template;
}

export async function getTemplate(id: string, actor: ReportActor) {
    return publicTemplate(await getRevision(id, actor));
}

async function persistVersion(buffer: Buffer, originalFilename: string, createdBy: string | null, signal: AbortSignal) {
    const manifest = await inspectReportJob(buffer, signal);
    signal.throwIfAborted();
    const id = randomUUID();
    await repository.reserveUpload(id);
    try {
        const storageKey = await storage.uploadTemplate(id, buffer);
        const metadata = {id, storageKey, createdBy, originalFilename, manifest, name: config.name, sha256: hashTemplate(buffer),
            generator: config.generator, contract: config.contract};
        signal.throwIfAborted();
        await repository.insertTemplate(metadata, createdBy === null);
        return publicTemplate(metadata);
    } catch (error) {
        await repository.cleanupUpload(id, storage.removeTemplateObject).catch(() =>
            logService('reports', 'uploadTemplate', LogLevels.ERROR, 'Pending upload cleanup deferred.'));
        throw error;
    }
}

export async function uploadTemplate(buffer: Buffer, name: unknown, originalFilename: unknown, actor: ReportActor, signal: AbortSignal) {
    authorizeTemplateAccess(actor);
    validateTemplateUploadMetadata(name);
    return persistVersion(buffer, validateTemplateFilename(originalFilename), actor.id, signal);
}

// CLI only. A missing actor is never accepted by the HTTP upload path.
export async function seedInitialTemplate(buffer: Buffer, originalFilename: string) {
    if ((await repository.listTemplates()).length) return;
    return persistVersion(buffer, validateTemplateFilename(originalFilename), null, new AbortController().signal);
}

export async function loadTemplateForGeneration(id: string, actor: ReportActor) {
    const template = await getRevision(id, actor);
    const buffer = await storage.downloadTemplate(template.id, template.storageKey);
    if (hashTemplate(buffer) !== template.sha256)
        throw new ApplicationError('TEMPLATE_INTEGRITY', 'Stored template failed its integrity check.', 409);
    return {template, buffer};
}

export async function downloadOriginalTemplate(id: string, actor: ReportActor) {
    const {buffer} = await loadTemplateForGeneration(id, actor);
    return {buffer, filename: buildReportFilename()};
}

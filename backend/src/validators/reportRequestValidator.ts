import {currentReportYear, reportConfig} from '../config/reportConfig.js';
import type {ReportGenerateInput} from '../types/report.js';
import {ApplicationError} from '../utils/applicationError.js';

export function validateReportTemplateId(value: unknown) {
    if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
        throw new ApplicationError('INVALID_TEMPLATE_ID', 'Invalid template ID.', 400);
    return value.toLowerCase();
}

export function validateTemplateUploadMetadata(name: unknown) {
    if (name !== reportConfig.name)
        throw new ApplicationError('INVALID_TEMPLATE_NAME', 'Only Annual Report is supported.', 400);
    return name;
}

export function validateTemplateFilename(filename: unknown): string {
    if (typeof filename !== 'string' || !/\.docx$/i.test(filename) ||
        /[\\/\x00-\x1f\x7f]/.test(filename) || Buffer.byteLength(filename, 'utf8') > 1024)
        throw new ApplicationError('INVALID_TEMPLATE_FILENAME', 'Use a valid .docx filename.', 400);
    return filename;
}

export function validateGenerateReportRequest(body: unknown): ReportGenerateInput {
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).some(k => !['templateId', 'year', 'captions'].includes(k)))
        throw new ApplicationError('INVALID_REPORT', 'Expected a template ID and reporting year.', 400);
    const {templateId, year, captions} = body as Record<string, unknown>;
    if (captions !== undefined && (!captions || typeof captions !== 'object' || Array.isArray(captions) || Object.keys(captions).length))
        throw new ApplicationError('INVALID_CAPTIONS', 'This template has no caption fields.', 400);
    if (typeof year !== 'number' || !Number.isInteger(year) || year < reportConfig.minYear || year > currentReportYear())
        throw new ApplicationError('INVALID_YEAR', 'Choose a year from 2000 through the current year.', 400);
    return {templateId: validateReportTemplateId(templateId), year};
}

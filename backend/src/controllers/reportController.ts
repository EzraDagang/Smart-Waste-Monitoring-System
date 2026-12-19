import type {Request, RequestHandler, Response} from 'express';
import {reportConfig} from '../config/reportConfig.js';
import * as templateService from '../services/reportTemplateService.js';
import * as reportService from '../services/reportService.js';
import type {ReportActor} from '../types/report.js';
import {ApplicationError} from '../utils/applicationError.js';
import {validateGenerateReportRequest, validateReportTemplateId} from '../validators/reportRequestValidator.js';

function actor(req: Request): ReportActor {
    if (!req.user || !req.staffRole) throw new ApplicationError('FORBIDDEN', 'Staff access required.', 403);
    return {id: req.user.id, role: req.staffRole};
}

function attachment(res: Response, file: {buffer: Buffer, filename: string}) {
    res.attachment(file.filename).type(reportConfig.mime).send(file.buffer);
}

export const listTemplates: RequestHandler = async (req, res) => {
    res.json(await templateService.listTemplates(actor(req)));
};
export const getTemplate: RequestHandler = async (req, res) => {
    res.json(await templateService.getTemplate(validateReportTemplateId(req.params.templateId), actor(req)));
};
export const uploadTemplate: RequestHandler = async (req, res) => {
    const {buffer, name} = res.locals.reportUpload;
    const version = await templateService.uploadTemplate(buffer, name, actor(req), res.locals.reportSignal);
    res.status(201).json(version);
};
export const downloadTemplate: RequestHandler = async (req, res) => {
    attachment(res, await templateService.downloadOriginalTemplate(validateReportTemplateId(req.params.templateId), actor(req)));
};
export const generateReport: RequestHandler = async (req, res) => {
    const input = validateGenerateReportRequest(req.body);
    attachment(res, await reportService.generateReport(input, actor(req), res.locals.reportSignal));
};

import type {Request, RequestHandler, Response} from 'express';
import {reportConfig} from '../config/reportConfig.js';
import * as templateService from '../services/reportTemplateService.js';
import * as reportService from '../services/reportService.js';
import {listReportYears as fetchReportYears} from '../services/reportDataService.js';
import type {ReportActor} from '../types/report.js';
import {ApplicationError} from '../utils/applicationError.js';
import {validateGenerateReportRequest, validateReportTemplateId} from '../validators/reportRequestValidator.js';

function actor(req: Request): ReportActor {
    if (!req.user || (req.userRole !== 'admin' && req.userRole !== 'super_admin'))
        throw new ApplicationError('FORBIDDEN', 'Staff access required.', 403);
    return {id: req.user.id, role: req.userRole};
}

function attachment(res: Response, file: {buffer: Buffer, filename: string}) {
    res.attachment(file.filename).type(reportConfig.mime).send(file.buffer);
}

export const listTemplates: RequestHandler = async (req, res) => {
    res.json(await templateService.listTemplates(actor(req)));
};
export const listReportYears: RequestHandler = async (req, res) => {
    actor(req);
    res.json(await fetchReportYears());
};
export const getTemplate: RequestHandler = async (req, res) => {
    res.json(await templateService.getTemplate(validateReportTemplateId(req.params.templateId), actor(req)));
};
export const uploadTemplate: RequestHandler = async (req, res) => {
    const {buffer, name, originalFilename} = res.locals.reportUpload;
    const version = await templateService.uploadTemplate(buffer, name, originalFilename, actor(req), res.locals.reportSignal);
    res.status(201).json(version);
};
export const downloadTemplate: RequestHandler = async (req, res) => {
    attachment(res, await templateService.downloadOriginalTemplate(validateReportTemplateId(req.params.templateId), actor(req)));
};
export const generateReport: RequestHandler = async (req, res) => {
    const input = validateGenerateReportRequest(req.body);
    attachment(res, await reportService.generateReport(input, actor(req), res.locals.reportSignal));
};

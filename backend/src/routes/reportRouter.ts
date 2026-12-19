import express, {type ErrorRequestHandler} from 'express';
import {reportConfig} from '../config/reportConfig.js';
import * as controller from '../controllers/reportController.js';
import {isStaff} from '../middleware/authMiddleware.js';
import {reportRequestGuard} from '../middleware/reportRequestGuard.js';
import {reportGenerationGuard} from '../middleware/reportGenerationGuard.js';
import {reportUpload} from '../middleware/reportUpload.js';
import {ApplicationError} from '../utils/applicationError.js';

const router = express.Router();
router.use(isStaff, (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});
router.get('/templates', controller.listTemplates);
router.get('/years', controller.listReportYears);
router.get('/templates/:templateId', controller.getTemplate);
router.get('/templates/:templateId/download', controller.downloadTemplate);
router.post('/templates', reportRequestGuard, reportGenerationGuard,
    express.raw({type: 'multipart/form-data', limit: reportConfig.uploadBytes + 16384, inflate: false}),
    reportUpload, controller.uploadTemplate);
router.post('/generate', reportRequestGuard, reportGenerationGuard,
    express.json({limit: '4kb', inflate: false}), controller.generateReport);

// Never pass SQL, object keys or parser payloads to the shared development error response.
const safeReportError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.destroyed || res.writableEnded) return;
    if (error instanceof ApplicationError) return next(error);
    if (error?.status === 413) return next(new ApplicationError('REPORT_TOO_LARGE', 'Report request exceeds the size limit.', 413));
    if ([400, 415].includes(error?.status)) return next(new ApplicationError('INVALID_REPORT', 'Malformed report request.', 400));
    next(new ApplicationError('REPORT_FAILED', 'Could not process the Annual Report.', 500));
};
router.use(safeReportError);
export default router;

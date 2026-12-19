import busboy from 'busboy';
import type {RequestHandler} from 'express';
import {reportConfig} from '../config/reportConfig.js';
import {ApplicationError} from '../utils/applicationError.js';

export const reportUpload: RequestHandler = (req, res, next) => {
    const invalid = new ApplicationError('INVALID_UPLOAD', 'Send one .docx file and the name Annual Report.', 400);
    if (!Buffer.isBuffer(req.body)) return next(invalid);
    try {
        const parser = busboy({headers: req.headers, defParamCharset: 'utf8', limits: {
            fileSize: reportConfig.uploadBytes + 1, files: 1, fields: 1, fieldSize: 64, parts: 3,
        }});
        const chunks: Buffer[] = [];
        let name: string | undefined;
        let originalFilename: string | undefined;
        let error: ApplicationError | undefined;
        const reject = () => {error = invalid;};
        parser.on('file', (key, stream, info) => {
            if (key !== 'file' || !/\.docx$/i.test(info.filename ?? '')) reject();
            originalFilename = info.filename;
            stream.on('limit', () => {
                error = new ApplicationError('REPORT_TOO_LARGE', 'Maximum template size is 10 MiB.', 413);
            });
            stream.on('error', reject);
            stream.on('data', chunk => chunks.push(chunk));
        });
        parser.on('field', (key, value, info) => {
            if (key !== 'name' || info.valueTruncated || name !== undefined) reject();
            name = value;
        });
        parser.on('filesLimit', reject).on('fieldsLimit', reject).on('partsLimit', reject);
        parser.on('error', reject);
        parser.once('close', () => {
            if (error || !chunks.length || !name || !originalFilename) return next(error ?? invalid);
            res.locals.reportUpload = {buffer: Buffer.concat(chunks), name, originalFilename};
            next();
        });
        parser.end(req.body);
    } catch {
        next(invalid);
    }
};

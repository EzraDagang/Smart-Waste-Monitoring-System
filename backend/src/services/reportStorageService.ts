import {supabaseClient} from '../config/databaseConnection.js';
import {reportConfig} from '../config/reportConfig.js';
import {ApplicationError} from '../utils/applicationError.js';
import {validateReportTemplateId} from '../validators/reportRequestValidator.js';

const storage = () => supabaseClient.storage.from(reportConfig.bucket);
function objectKey(id: string) {
    return 'annual/' + validateReportTemplateId(id) + '.docx';
}
function unavailable() {
    return new ApplicationError('REPORT_STORAGE', 'Annual Report storage is unavailable.', 503);
}

export async function uploadTemplate(id: string, buffer: Buffer) {
    const key = objectKey(id);
    const {error} = await storage().upload(key, buffer, {contentType: reportConfig.mime, upsert: false});
    if (error) throw unavailable();
    return key;
}

export async function downloadTemplate(id: string, storageKey: string) {
    if (storageKey !== objectKey(id)) throw unavailable();
    const {data, error} = await storage().download(storageKey);
    if (error || !data.size || data.size > reportConfig.uploadBytes) throw unavailable();
    return Buffer.from(await data.arrayBuffer());
}

export async function removeTemplateObject(id: string) {
    const {error} = await storage().remove([objectKey(id)]);
    if (error) throw unavailable();
}

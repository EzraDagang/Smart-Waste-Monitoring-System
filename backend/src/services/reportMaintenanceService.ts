import {interruptStaleJobs} from '../repositories/reportGenerationRepository.js';
import {cleanupUpload, staleUploads} from '../repositories/reportTemplateRepository.js';
import {LogLevels, logService} from '../utils/logger.js';
import {removeTemplateObject} from './reportStorageService.js';

export async function reconcileReportArtifacts() {
    await interruptStaleJobs();
    for (const {id} of await staleUploads()) {
        await cleanupUpload(id, removeTemplateObject).catch(() =>
            logService('reports', 'reconcileReportArtifacts', LogLevels.ERROR, 'Pending upload cleanup failed.'));
    }
}

import { beforeEach, describe, expect, it, vi } from 'vitest';
import cron from 'node-cron';
import { db, supabaseClient } from '../../config/databaseConnection.js';
import { LogLevels, logService } from '../../utils/logger.js';
import { setupCleanupCron } from '../../config/cleanupCron.js';
import { reconcileReportArtifacts } from '../../services/reportMaintenanceService.js';

vi.mock('node-cron', () => ({ default: { schedule: vi.fn() } }));
vi.mock('../../services/reportMaintenanceService.js', () => ({ reconcileReportArtifacts: vi.fn() }));
vi.mock('../../config/databaseConnection.js', () => ({
    db: { transaction: vi.fn() },
    supabaseClient: { from: vi.fn() },
}));
vi.mock('../../utils/logger.js', () => ({
    LogLevels: { INFO: 'INFO', ERROR: 'ERROR', DEBUG: 'DEBUG' },
    logService: vi.fn(),
}));

const transaction = vi.mocked(db.transaction);
const from = vi.mocked(supabaseClient.from);
const log = vi.mocked(logService);
const schedule = vi.mocked(cron.schedule);
const runScheduledCleanup = async () => {
    const task = schedule.mock.calls[0]![1];
    if (typeof task !== 'function') throw new Error('Expected scheduled callback');
    await task({} as never);
};

const queryColumns = (data: unknown, error: unknown = null) => {
    const query = { select: vi.fn(), eq: vi.fn(), lt: vi.fn() };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.lt.mockResolvedValue({ data, error });
    from.mockReturnValue(query as never);
};

describe('setupCleanupCron', () => {
    beforeEach(() => vi.clearAllMocks());

    it('logs a recovery failure and continues with column cleanup', async () => {
        transaction.mockRejectedValueOnce(new Error('recovery database unavailable'));
        queryColumns([]);
        setupCleanupCron();
        await runScheduledCleanup();

        expect(from).toHaveBeenCalledWith('waste_columns');
        expect(reconcileReportArtifacts).toHaveBeenCalledOnce();
        expect(log).toHaveBeenCalledWith(
            'cleanup-cron', 'cleanupRecords', LogLevels.ERROR,
            'Failed to clean up recovery records',
            expect.objectContaining({ errorType: 'INTERNAL_ERROR', cause: 'recovery database unavailable' }),
        );
        expect(log).toHaveBeenCalledWith(
            'cleanup-cron', 'cleanupColumn', LogLevels.INFO, 'No deactivated columns to remove.',
        );
    });

    it('logs Supabase query errors instead of silently treating them as success', async () => {
        transaction.mockResolvedValueOnce([] as never);
        queryColumns(null, { code: 'PGRST116', message: 'Column lookup failed' });
        setupCleanupCron();
        await runScheduledCleanup();

        expect(log).toHaveBeenCalledWith(
            'cleanup-cron', 'cleanupColumn', LogLevels.ERROR,
            'Failed to clean up deactivated columns',
            expect.objectContaining({ errorType: 'NOT_FOUND', statusCode: 404 }),
        );
    });
});

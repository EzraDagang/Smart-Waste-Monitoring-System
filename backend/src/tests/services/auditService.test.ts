import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { inArray } from 'drizzle-orm';
import AuditService from '../../services/auditService.js';
import { db, supabaseClient } from '../../config/databaseConnection.js';
import { auditLogs, wasteColumns, wasteSubmissionsRecovery } from '../../db/schema.js';
import { logService } from '../../utils/logger.js';
import type { AuditLog, AuditLogActionType, AuditLogInsert } from '../../types/auditLog.js';

vi.mock('../../config/databaseConnection.js', () => ({
    supabaseClient: { from: vi.fn() },
    db: { transaction: vi.fn() },
}));
vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(),
    LogLevels: { DEBUG: 'DEBUG', INFO: 'INFO', WARN: 'WARN', ERROR: 'ERROR' },
}));

const AUDIT_ID = '44444444-4444-4444-8444-444444444444';
const RECORD_ID = '11111111-1111-4111-8111-111111111111';
const SECOND_RECORD_ID = '22222222-2222-4222-8222-222222222222';
const ACTOR = 'admin@example.com';
const failure = new Error('database operation failed');
const tx: any = {};
const insertChain = { values: vi.fn(), returning: vi.fn() };
const query = {
    select: vi.fn(), insert: vi.fn(), single: vi.fn(), order: vi.fn(), in: vi.fn(), eq: vi.fn(),
    gt: vi.fn(), lt: vi.fn(), gte: vi.fn(), lte: vi.fn(), ilike: vi.fn(), range: vi.fn(),
};
const storedLog: AuditLog = {
    id: AUDIT_ID, created_at: '2026-10-27T04:00:00.000Z', performed_by: ACTOR,
    action_type: 'DELETE', record_id: RECORD_ID, old_data: null, new_data: null, status: 'PENDING RESTORE',
};

function thenable(response: any) {
    return { then: (resolve: (value: any) => unknown, reject?: (reason: any) => unknown) => Promise.resolve(response).then(resolve, reject) };
}

function resetTx() {
    tx.insert = vi.fn().mockReturnValue(insertChain);
    tx.execute = vi.fn().mockResolvedValue(undefined);
    tx.delete = vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) });
    tx.update = vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }),
    });
    insertChain.values.mockReturnValue(insertChain);
    insertChain.returning.mockResolvedValue([storedLog]);
}

beforeEach(() => {
    vi.resetAllMocks();
    resetTx();
    for (const fn of Object.values(query)) fn.mockReturnValue(query);
    query.select.mockReturnValue(query);
    query.insert.mockReturnValue(query);
    query.single.mockResolvedValue({ data: storedLog, error: null });
    vi.mocked(supabaseClient.from).mockReturnValue(query as never);
    vi.mocked(db.transaction).mockImplementation(async callback => callback(tx));
});

function entry(action: AuditLogActionType = 'DELETE'): AuditLogInsert {
    return { performed_by: ACTOR, action_type: action, record_id: RECORD_ID };
}

describe('AuditService.logAction', () => {
    it('TC-01: AuditLogInsert excludes id while AuditLog includes the generated id', () => {
        expectTypeOf<AuditLogInsert>().not.toHaveProperty('id');
        expectTypeOf<AuditLog>().toHaveProperty('id').toEqualTypeOf<string>();
    });

    describe.each([true, false])('generated ID (transaction=%s)', transactional => {
        const write = (input: AuditLogInsert) => AuditService.logAction(input, transactional ? tx : undefined);

        it('TC-02: Omits id on insert and returns the database-generated audit row', async () => {
            expect(await write(entry())).toBe(storedLog);
            if (transactional) {
                expect(tx.insert).toHaveBeenCalledExactlyOnceWith(auditLogs);
                expect(insertChain.values).toHaveBeenCalledExactlyOnceWith({
                    performedBy: ACTOR, actionType: 'DELETE', recordId: RECORD_ID,
                    oldData: null, newData: null, status: 'PENDING RESTORE',
                });
                expect(insertChain.returning).toHaveBeenCalledOnce();
                expect(supabaseClient.from).not.toHaveBeenCalled();
            } else {
                expect(supabaseClient.from).toHaveBeenCalledExactlyOnceWith('audit_logs');
                expect(query.insert).toHaveBeenCalledExactlyOnceWith([{
                    performed_by: ACTOR, action_type: 'DELETE', record_id: RECORD_ID, status: 'PENDING RESTORE',
                }]);
                expect(query.select).toHaveBeenCalledOnce();
                expect(query.single).toHaveBeenCalledOnce();
                expect(tx.insert).not.toHaveBeenCalled();
            }
        });

        it.each(['DELETE', 'DROP COLUMN', 'INSERT', 'UPDATE', 'ADD COLUMN', 'RESTORE'] as const)(
            'TC-03: Applies the status rule for %s', async action => {
                await write(entry(action));
                const payload = transactional ? insertChain.values.mock.calls[0]![0] : query.insert.mock.calls[0]![0][0];
                expect(payload.status).toBe(action === 'DELETE' || action === 'DROP COLUMN' ? 'PENDING RESTORE' : 'INFO LOG');
                expect(payload).not.toHaveProperty('id');
            },
        );

        it('TC-04: Preserves metadata and batch IDs in the path-specific representation', async () => {
            const ids = [RECORD_ID, SECOND_RECORD_ID];
            const oldData = { metric: 0 };
            const newData = { metric: false };
            await write({ ...entry('UPDATE'), record_id: ids, old_data: oldData, new_data: newData });
            if (transactional) {
                expect(insertChain.values).toHaveBeenCalledWith(expect.objectContaining({ recordId: JSON.stringify(ids), oldData, newData }));
            } else {
                expect(query.insert).toHaveBeenCalledWith([expect.objectContaining({ record_id: ids, old_data: oldData, new_data: newData })]);
            }
        });
    });

    it('TC-05: Propagates transactional rejection without Supabase fallback', async () => {
        insertChain.returning.mockRejectedValueOnce(failure);
        await expect(AuditService.logAction(entry(), tx)).rejects.toBe(failure);
        expect(supabaseClient.from).not.toHaveBeenCalled();
    });

    it.each([{ result: [] }, { result: [undefined] }])('TC-06: Rejects an empty transactional result ($result)', async ({ result }) => {
        insertChain.returning.mockResolvedValueOnce(result as any);
        await expect(AuditService.logAction(entry(), tx)).rejects.toThrow('Failed to log audit action');
    });

    it.each(['returned error', 'rejected query'])('TC-07: Propagates Supabase %s', async mode => {
        if (mode === 'returned error') query.single.mockResolvedValueOnce({ data: null, error: failure });
        else query.single.mockRejectedValueOnce(failure);
        await expect(AuditService.logAction(entry())).rejects.toBe(failure);
        expect(tx.insert).not.toHaveBeenCalled();
    });

    it('TC-08: Currently returns null when Supabase has no error but no data', async () => {
        query.single.mockResolvedValueOnce({ data: null, error: null });
        await expect(AuditService.logAction(entry())).resolves.toBeNull();
    });

    it('TC-09: Mutates the supplied entry status to the action-derived status', async () => {
        const input = entry('RESTORE');
        await AuditService.logAction(input);
        expect(input.status).toBe('INFO LOG');
    });

    it('TC-10: Normalizes absent transaction metadata to null and passes an absent record ID through', async () => {
        await AuditService.logAction({ performed_by: ACTOR, action_type: 'UPDATE' }, tx);
        expect(insertChain.values).toHaveBeenCalledWith(expect.objectContaining({ recordId: undefined, oldData: null, newData: null }));
    });
});

describe('AuditService.getLogs', () => {
    it('TC-11: Queries newest-first with exact count, filters and pagination', async () => {
        const rows = [storedLog];
        Object.assign(query, {});
        const filters = [{ field: 'status', value: 'PENDING RESTORE' }, { field: 'performed_by', value: 'admin' }];
        // Supabase query builders are awaitable; this keeps the same chain object testable.
        Object.defineProperty(query, 'then', { configurable: true, value: (resolve: any, reject: any) => Promise.resolve({ data: rows, error: null, count: 1 }).then(resolve, reject) });
        const result = await AuditService.getLogs(2, 10, filters);
        expect(supabaseClient.from).toHaveBeenCalledWith('audit_logs');
        expect(query.select).toHaveBeenCalledWith('*', { count: 'exact' });
        expect(query.order).toHaveBeenCalledWith('created_at', { ascending: false });
        expect(query.eq).toHaveBeenCalledWith('status', 'PENDING RESTORE');
        expect(query.ilike).toHaveBeenCalledWith('performed_by', '%admin%');
        expect(query.range).toHaveBeenCalledWith(10, 19);
        expect(result).toEqual({ data: rows, total: 1 });
        delete (query as any).then;
    });

    it('TC-12: Skips optional filters and pagination and normalizes a null count to zero', async () => {
        Object.defineProperty(query, 'then', { configurable: true, value: (resolve: any, reject: any) => Promise.resolve({ data: [], error: null, count: null }).then(resolve, reject) });
        await expect(AuditService.getLogs()).resolves.toEqual({ data: [], total: 0 });
        expect(query.range).not.toHaveBeenCalled();
        expect(query.eq).not.toHaveBeenCalled();
        delete (query as any).then;
    });

    it('TC-13: Propagates query errors', async () => {
        Object.defineProperty(query, 'then', { configurable: true, value: (resolve: any, reject: any) => Promise.resolve({ data: null, error: failure, count: null }).then(resolve, reject) });
        await expect(AuditService.getLogs()).rejects.toBe(failure);
        delete (query as any).then;
    });
});

describe('AuditService.restoreRecords', () => {
    it.each(['fetch error', 'null data', 'empty data'])('TC-14: Rejects %s recovery results', async mode => {
        if (mode === 'fetch error') query.in.mockResolvedValueOnce({ data: null, error: failure });
        else if (mode === 'null data') query.in.mockResolvedValueOnce({ data: null, error: null });
        else query.in.mockResolvedValueOnce({ data: [], error: null });
        const restore = AuditService.restoreRecords([RECORD_ID], AUDIT_ID, ACTOR);
        if (mode === 'fetch error') await expect(restore).rejects.toBe(failure);
        else await expect(restore).rejects.toThrow('Records not found in recovery');
    });

    it('TC-15: Restores returned records, removes recovery-only fields and writes restore audit atomically', async () => {
        const recovered = [{ id: RECORD_ID, value: 'x', deleted_at: 'yesterday', delete_log_id: AUDIT_ID }];
        query.in.mockResolvedValueOnce({ data: recovered, error: null });
        const result = await AuditService.restoreRecords([RECORD_ID], AUDIT_ID, ACTOR);
        expect(result).toBe(recovered);
        expect(db.transaction).toHaveBeenCalledOnce();
        expect(tx.execute).toHaveBeenCalledOnce();
        expect(tx.delete).toHaveBeenCalledWith(wasteSubmissionsRecovery);
        expect(tx.update).toHaveBeenCalledWith(auditLogs);
        expect(insertChain.values).toHaveBeenCalledWith(expect.objectContaining({ actionType: 'RESTORE', recordId: JSON.stringify([RECORD_ID]) }));
        const sqlStatement = tx.execute.mock.calls[0]![0];
        expect(sqlStatement.queryChunks).toBeDefined();
    });

    it('TC-16: Propagates transaction failures', async () => {
        query.in.mockResolvedValueOnce({ data: [{ id: RECORD_ID }], error: null });
        vi.mocked(db.transaction).mockRejectedValueOnce(failure);
        await expect(AuditService.restoreRecords([RECORD_ID], AUDIT_ID, ACTOR)).rejects.toBe(failure);
    });
});

describe('AuditService.restoreColumn', () => {
    it('TC-17: Propagates column fetch errors', async () => {
        query.single.mockResolvedValueOnce({ data: null, error: failure });
        await expect(AuditService.restoreColumn('Weight', AUDIT_ID, ACTOR)).rejects.toBe(failure);
        expect(db.transaction).not.toHaveBeenCalled();
    });

    it.each([false, true])('TC-18: Restores column transactionally when already active=%s', async active => {
        query.single.mockResolvedValueOnce({ data: { is_active: active }, error: null });
        await expect(AuditService.restoreColumn('Weight', AUDIT_ID, ACTOR)).resolves.toBeUndefined();
        expect(db.transaction).toHaveBeenCalledOnce();
        expect(tx.update).toHaveBeenCalledWith(wasteColumns);
        expect(tx.update).toHaveBeenCalledWith(auditLogs);
        expect(insertChain.values).toHaveBeenCalledWith(expect.objectContaining({ actionType: 'RESTORE', recordId: 'Weight' }));
        if (active) expect(logService).toHaveBeenCalledWith('AuditService', 'restoreColumn', 'ERROR', expect.stringContaining('already active'), undefined);
    });

    it('TC-19: Propagates transaction failures', async () => {
        query.single.mockResolvedValueOnce({ data: { is_active: false }, error: null });
        vi.mocked(db.transaction).mockRejectedValueOnce(failure);
        await expect(AuditService.restoreColumn('Weight', AUDIT_ID, ACTOR)).rejects.toBe(failure);
    });
});

describe('AuditService.deleteRecordsPermanently', () => {
    it('TC-20: Parses supported record ID formats and expires the audit log', async () => {
        const cases: Array<[any, string[]]> = [
            [[RECORD_ID, SECOND_RECORD_ID], [RECORD_ID, SECOND_RECORD_ID]],
            [`["${RECORD_ID}","${SECOND_RECORD_ID}"]`, [RECORD_ID, SECOND_RECORD_ID]],
            ['[bad-json]', ['bad-json']], [' plain-id ', ['plain-id']], [null, []], ['', []],
        ];
        for (const [recordId, expected] of cases) {
            query.single.mockResolvedValueOnce({ data: { record_id: recordId }, error: null });
            await AuditService.deleteRecordsPermanently(AUDIT_ID);
            expect(tx.delete).toHaveBeenCalledWith(wasteSubmissionsRecovery);
            expect(tx.update).toHaveBeenCalledWith(auditLogs);
            expect(tx.delete.mock.results.at(-1)?.value.where).toHaveBeenCalledWith(
                inArray(wasteSubmissionsRecovery.id, expected),
            );
        }
    });

    it('TC-21: Propagates audit-log lookup and transaction failures', async () => {
        query.single.mockResolvedValueOnce({ data: null, error: failure });
        await expect(AuditService.deleteRecordsPermanently(AUDIT_ID)).rejects.toBe(failure);
        query.single.mockResolvedValueOnce({ data: { record_id: RECORD_ID }, error: null });
        vi.mocked(db.transaction).mockRejectedValueOnce(failure);
        await expect(AuditService.deleteRecordsPermanently(AUDIT_ID)).rejects.toBe(failure);
    });
});

describe('AuditService.deleteColumnPermanently', () => {
    it('TC-22: Drops the resolved database column and expires the audit log', async () => {
        query.single.mockResolvedValueOnce({ data: { record_id: 'Weight' }, error: null });
        query.single.mockResolvedValueOnce({ data: { column_name: 'weight_value' }, error: null });
        await AuditService.deleteColumnPermanently(AUDIT_ID);
        expect(supabaseClient.from).toHaveBeenNthCalledWith(1, 'audit_logs');
        expect(supabaseClient.from).toHaveBeenNthCalledWith(2, 'waste_columns');
        expect(tx.execute).toHaveBeenCalledOnce();
        expect(tx.update).toHaveBeenCalledWith(auditLogs);
    });

    it.each([1, 2])('TC-23: Propagates lookup error at lookup step %s', async step => {
        if (step === 1) query.single.mockResolvedValueOnce({ data: null, error: failure });
        else {
            query.single.mockResolvedValueOnce({ data: { record_id: 'Weight' }, error: null });
            query.single.mockResolvedValueOnce({ data: null, error: failure });
        }
        await expect(AuditService.deleteColumnPermanently(AUDIT_ID)).rejects.toBe(failure);
        expect(db.transaction).not.toHaveBeenCalled();
    });

    it('TC-24: Propagates transaction failures', async () => {
        query.single.mockResolvedValueOnce({ data: { record_id: 'Weight' }, error: null });
        query.single.mockResolvedValueOnce({ data: { column_name: 'weight_value' }, error: null });
        vi.mocked(db.transaction).mockRejectedValueOnce(failure);
        await expect(AuditService.deleteColumnPermanently(AUDIT_ID)).rejects.toBe(failure);
    });
});

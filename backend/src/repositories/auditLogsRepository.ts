import { db, supabaseClient } from '../config/databaseConnection.js';
import { eq, inArray } from 'drizzle-orm';
import { auditLogs } from '../db/schema.js';
import type { AuditLogInsert } from '../types/auditLog.js';
import { applyFilters, type Filter } from '../utils/filter.js';
import { applyPagination } from '../utils/pagination.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function list(page?: number, pageSize?: number, filters?: Filter[]) {
    let query = supabaseClient
        .from('audit_logs')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false });

    query = applyFilters(query, filters, {
        exactFields: ['action_type', 'status'],
    });

    query = applyPagination(query, page, pageSize);

    return query;
}

export function insertInTransaction(tx: Transaction, record: typeof auditLogs.$inferInsert) {
    return tx.insert(auditLogs).values(record).returning();
}

export function insert(insertData: AuditLogInsert) {
    return supabaseClient.from('audit_logs').insert([insertData]).select().single();
}

export function getById(logId: string) {
    return supabaseClient.from('audit_logs').select().eq('id', logId).single();
}

export function setStatus(tx: Transaction, logId: string, status: 'RESTORED' | 'EXPIRED') {
    return tx.update(auditLogs).set({ status }).where(eq(auditLogs.id, logId));
}

export function expireByIds(tx: Transaction, ids: string[]) {
    return tx.update(auditLogs).set({ status: 'EXPIRED' }).where(inArray(auditLogs.id, ids));
}

export function expireByRecordIds(tx: Transaction, recordIds: string[]) {
    return tx.update(auditLogs).set({ status: 'EXPIRED' }).where(inArray(auditLogs.recordId, recordIds));
}

import { db, supabaseClient } from '../config/databaseConnection.js';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { wasteColumns } from '../db/schema.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function listActive() {
    return supabaseClient.from('waste_columns').select('*').eq('is_active', true).order('id', { ascending: true });
}

export function listExpired(expiryDate: Date) {
    return supabaseClient.from('waste_columns')
        .select('column_name, label')
        .eq('is_active', false)
        .lt('deactivated_at', expiryDate.toISOString());
}

export function getByLabel(columnLabel: string) {
    return supabaseClient.from('waste_columns').select('*').eq('label', columnLabel).single();
}

export function getNameByLabel(columnLabel: string) {
    return supabaseClient.from('waste_columns').select('column_name').eq('label', columnLabel).single();
}

export function restore(tx: Transaction, columnLabel: string) {
    return tx
        .update(wasteColumns)
        .set({ isActive: true, deactivatedAt: null })
        .where(eq(wasteColumns.label, columnLabel));
}

export function getMetadata(fieldKeys: string[]) {
    return db
        .select({
            columnName: wasteColumns.columnName,
            label: wasteColumns.label,
            type: wasteColumns.type,
        })
        .from(wasteColumns)
        .where(inArray(wasteColumns.columnName, fieldKeys));
}

export function findInactiveByLabel(colLabel: string) {
    return db
        .select()
        .from(wasteColumns)
        .where(and(eq(wasteColumns.label, colLabel), eq(wasteColumns.isActive, false)))
        .limit(1);
}

export function setUnit(tx: Transaction, colName: string, normalizedUnit: string) {
    return tx.execute(sql`
        UPDATE waste_columns SET unit = ${normalizedUnit}
        WHERE column_name = ${colName}
        RETURNING column_name
    `);
}

export function deactivate(tx: Transaction, colName: string) {
    return tx
        .update(wasteColumns)
        .set({ isActive: false, deactivatedAt: new Date() })
        .where(sql`${wasteColumns.columnName} = ${colName}`)
        .returning({ label: wasteColumns.label });
}

export function findActiveByName(metricKey: string) {
    return db
        .select()
        .from(wasteColumns)
        .where(and(eq(wasteColumns.columnName, metricKey), eq(wasteColumns.isActive, true)));
}

import { db, supabaseClient } from '../config/databaseConnection.js';
import { inArray, lt, sql } from 'drizzle-orm';
import { wasteSubmissionsRecovery } from '../db/schema.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function getByIds(ids: string[]) {
    return supabaseClient.from('waste_submissions_recovery').select('*').in('id', ids);
}

export function removeByIds(tx: Transaction, ids: string[]) {
    return tx.delete(wasteSubmissionsRecovery).where(inArray(wasteSubmissionsRecovery.id, ids));
}

export function removeExpired(tx: Transaction, expiryDate: Date) {
    return tx.delete(wasteSubmissionsRecovery)
        .where(lt(wasteSubmissionsRecovery.deletedAt, expiryDate))
        .returning({ deleteLogId: wasteSubmissionsRecovery.deleteLogId });
}

export async function insert(tx: Transaction, itemToDelete: Record<string, unknown>, logId: string) {
    const recoveryColumns = Object.keys(itemToDelete);
    const recoveryColumnList = sql.join(
        recoveryColumns.map((column) => sql.identifier(column)),
        sql`, `,
    );
    const recoveryValues = recoveryColumns.map((column) => sql`${itemToDelete[column]}`);

    await tx.execute(sql`
        INSERT INTO waste_submissions_recovery (${recoveryColumnList}, delete_log_id)
        VALUES (${sql.join(recoveryValues, sql`, `)}, ${logId})
    `);
}

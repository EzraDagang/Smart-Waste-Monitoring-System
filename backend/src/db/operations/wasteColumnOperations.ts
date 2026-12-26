import { db, supabaseClient } from '../../config/databaseConnection.js';
import { sql } from 'drizzle-orm';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Keep database routines separate from repositories that own a single table.
export function toggleFormField(colName: string) {
    return supabaseClient.rpc('toggle_field_is_in_form', {
        col_name: colName,
    });
}

export function addColumn(
    tx: Transaction,
    colName: string,
    colType: string,
    defaultValueFormatted: string | null,
    colLabel: string,
) {
    return tx.execute(sql`
        SELECT add_waste_data_column(
            ${colName}::text,
            ${colType}::text,
            ${defaultValueFormatted}::text,
            ${colLabel}::text
        )
    `);
}

export function dropColumn(tx: Transaction, columnName: string) {
    return tx.execute(sql`
        SELECT drop_allowed_waste_data_column(${columnName}::text)
    `);
}

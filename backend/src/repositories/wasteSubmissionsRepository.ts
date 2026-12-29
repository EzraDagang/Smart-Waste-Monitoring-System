import { db, supabaseClient } from '../config/databaseConnection.js';
import { and, desc, eq, getTableColumns, gte, gt, lt, lte, sql } from 'drizzle-orm';
import { wasteSubmissions } from '../db/schema.js';
import type { WasteSubmission } from '../types/wasteSubmission.js';
import type { KpiTargetRow } from './kpiTargetsRepository.js';
import { ApplicationError } from '../utils/applicationError.js';
import { wasteInputKeys, type WasteWeightInputs } from '../utils/wasteWeights.js';
import { applyFilters, type Filter } from '../utils/filter.js';
import { applyPagination } from '../utils/pagination.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function getTrainingRecords() {
    return supabaseClient
        .from('waste_submissions')
        .select('*', { count: 'exact' })
        .eq('status', 'Approved')
        .order('date', { ascending: false })
        .limit(3000);
}

export function getStatus(id: string) {
    return supabaseClient.from('waste_submissions').select('status, batch_id').eq('id', id).single();
}

export function getBatch(batchId: string) {
    return supabaseClient.from('waste_submissions').select('*').eq('batch_id', batchId);
}

export function getPending() {
    return supabaseClient
        .from('waste_submissions')
        .select('*')
        .eq('status', 'Pending')
        .order('created_at', { ascending: false });
}

export function getById(id: string) {
    return supabaseClient.from('waste_submissions').select('*').eq('id', id).single();
}

export function getDashboardPage(year: string, offset: number, pageSize: number) {
    return supabaseClient
        .from('waste_submissions')
        .select(['id', 'date', ...wasteInputKeys].join(','))
        .eq('status', 'Approved')
        .gte('date', `${year}-01-01`)
        .lte('date', `${year}-12-31`)
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1)
        .returns<(WasteWeightInputs & { date: string })[]>();
}

export function listApproved(page?: number, pageSize?: number, filters?: Filter[]) {
    let query = supabaseClient
        .from('waste_submissions')
        .select('*', { count: 'exact' })
        .eq('status', 'Approved')
        .order('date', { ascending: false })
        .order('id', { ascending: false });

    query = applyFilters(query, filters, {
        exactFields: ['id', 'collection_point_id', 'data_resource'],
    });

    query = applyPagination(query, page, pageSize);

    return query;
}

export async function listForGrouping(filters?: Filter[], submittedBy?: string) {
    let query = supabaseClient
        .from('waste_submissions')
        .select('*', { count: 'exact' })
        .order('date', { ascending: false });

    if (submittedBy) {
        query = query.eq('submitted_by', submittedBy);
    }

    // Apply filters before reading bounded chunks so results beyond the
    // database's per-request limit are included in batch counts.
    query = applyFilters(query, filters, {
        exactFields: ['data_resource', 'status'],
    });

    const chunkSize = 1000;
    const records: WasteSubmission[] = [];
    let rawTotal: number | null = null;
    for (let offset = 0; ; offset += chunkSize) {
        const { data, error, count } = await query.range(offset, offset + chunkSize - 1);
        if (error) {
            throw error;
        }
        const chunk = (data as WasteSubmission[] | null) || [];
        records.push(...chunk);
        if (rawTotal === null && count != null) rawTotal = count;
        if (chunk.length === 0 || (rawTotal !== null && records.length >= rawTotal) || chunk.length < chunkSize) break;
    }
    return records;
}

export async function insertPending(tx: Transaction, processedData: Record<string, unknown>[]) {
    const columns = [...new Set(processedData.flatMap((record) => Object.keys(record)))];
    const columnList = sql.join(
        columns.map((column) => sql.identifier(column)),
        sql`, `,
    );

    const valueRows = processedData.map((record) => {
        const rowValues = columns.map((col) => (Object.hasOwn(record, col) ? sql`${record[col]}` : sql`DEFAULT`));
        return sql`(${sql.join(rowValues, sql`, `)})`;
    });

    const result = await tx.execute(sql`
        INSERT INTO waste_submissions (${columnList})
        VALUES ${sql.join(valueRows, sql`, `)}
        RETURNING *
    `);

    const inserted = result as unknown as Record<string, any>[];

    return inserted;
}

export async function updateStatus(
    tx: Transaction,
    id: string,
    batchId: string | null,
    status: 'Approved' | 'Rejected',
    performedBy: string,
) {
    const whereClause = batchId ? sql`batch_id = ${batchId}` : sql`id = ${id}`;

    const updateResult = await tx.execute(sql`
        UPDATE waste_submissions
        SET status = ${status}, reviewed_by = ${performedBy}
        WHERE ${whereClause}
        RETURNING *
    `);

    const updated = updateResult as unknown as Record<string, any>[];

    return updated;
}

export async function insertApproved(tx: Transaction, processedData: Record<string, unknown>[]) {
    // Preserve every supplied field, including fields present only in later rows.
    const columns = [...new Set(processedData.flatMap((record) => Object.keys(record)))];
    const schemaColumns = new Set(Object.values(getTableColumns(wasteSubmissions)).map((column) => column.name));
    const dynamicColumns = columns.filter((column) => !schemaColumns.has(column));

    // Dynamic columns are not represented by the static Drizzle schema.
    // Validate their physical names using the same table resolution as the INSERT.
    if (dynamicColumns.length > 0) {
        const columnRows = await tx.execute(sql`
            SELECT attname AS column_name
            FROM pg_catalog.pg_attribute
            WHERE attrelid = 'waste_submissions'::regclass
              AND attnum > 0
              AND NOT attisdropped
              AND attname IN (${sql.join(
                  dynamicColumns.map((column) => sql`${column}`),
                  sql`, `,
              )})
        `);
        const validColumns = new Set(
            (columnRows as unknown as { column_name: string }[]).map((column) => column.column_name),
        );
        const unknownColumns = dynamicColumns.filter((column) => !validColumns.has(column));
        if (unknownColumns.length > 0) {
            throw new ApplicationError(
                'VALIDATION_ERROR',
                `Unknown submission columns: ${unknownColumns.join(', ')}`,
                400,
            );
        }
    }

    const columnList = sql.join(
        columns.map((column) => sql.identifier(column)),
        sql`, `,
    );
    const valueRows = processedData.map((record) => {
        const rowValues = columns.map((column) => {
            const value = record[column];
            // Omitted/undefined fields use database defaults; explicit null stays null.
            return value === undefined ? sql`DEFAULT` : sql`${value}`;
        });
        return sql`(${sql.join(rowValues, sql`, `)})`;
    });

    const result = await tx.execute(sql`
        INSERT INTO waste_submissions (${columnList})
        VALUES ${sql.join(valueRows, sql`, `)}
        RETURNING *
    `);

    const inserted = result as unknown as Record<string, any>[];

    return inserted;
}

export async function getRawById(id: string) {
    const oldResult = await db.execute(sql`
        SELECT * FROM waste_submissions WHERE id = ${id} LIMIT 1
    `);
    const oldData = (oldResult as unknown as Record<string, any>[])[0];

    return oldData;
}

export async function update(tx: Transaction, id: string, updatePayload: Record<string, unknown>) {
    const updateKeys = Object.keys(updatePayload);

    const setClause = sql.join(
        updateKeys.map((key) => {
            const column = sql.identifier(key);
            return sql`${column} = ${updatePayload[key]}`;
        }),
        sql`, `,
    );

    const updateResult = await tx.execute(sql`
    UPDATE waste_submissions
    SET ${setClause}
    WHERE id = ${id}
    RETURNING *
    `);

    const updated = (updateResult as unknown as Record<string, any>[])[0];

    return updated;
}

export async function remove(tx: Transaction, id: string) {
    const deletedRows = await tx.execute(sql`
        DELETE FROM waste_submissions WHERE id = ${id}
        RETURNING *
    `);
    const itemToDelete = (deletedRows as unknown as Record<string, any>[])[0];

    return itemToDelete;
}

export async function removeByIds(tx: Transaction, ids: string[]) {
    const deletedRows = await tx.execute(sql`
        DELETE FROM waste_submissions
        WHERE id IN (${sql.join(
            ids.map((id) => sql`${id}`),
            sql`, `,
        )})
        RETURNING *
    `);
    const itemsToDelete = deletedRows as unknown as Record<string, any>[];

    return itemsToDelete;
}

export async function restore(tx: Transaction, cleanedItemToRestore: Record<string, unknown>[]) {
    const columns = Object.keys(cleanedItemToRestore[0]!);
    const columnList = sql.join(
        columns.map((column) => sql.identifier(column)),
        sql`, `,
    );
    const valueRows = cleanedItemToRestore.map((record) => {
        const rowValues = columns.map((col) => sql`${record[col]}`);
        return sql`(${sql.join(rowValues, sql`, `)})`;
    });

    await tx.execute(sql`
        INSERT INTO waste_submissions (${columnList})
        VALUES ${sql.join(valueRows, sql`, `)}
    `);
}

export function getKpiObservations(target: KpiTargetRow, reader: Pick<typeof db, 'select'> = db, throughDate = target.endDate) {
    // Count submissions as rows; otherwise quote the configured metric column for aggregation.
    const metric = target.aggregation === 'count' || target.metricKey === 'submissions' ? sql`1` : sql.identifier(target.metricKey!);
    // Only approved submissions within the KPI period contribute to progress.
    // Optional scope fields narrow the results when they have a value.
    const filters = and(
        eq(wasteSubmissions.status, 'Approved'),
        gte(wasteSubmissions.date, target.startDate),
        lte(wasteSubmissions.date, throughDate < target.endDate ? throughDate : target.endDate),
        target.collectionPointId != null
            ? sql`${sql.identifier('collection_point_id')} = ${target.collectionPointId}`
            : undefined,
        target.disposalMethod ? eq(wasteSubmissions.mainDisposalMethod, target.disposalMethod) : undefined,
    );
    // Aggregate each day's matching rows according to the KPI's selected rule.
    const expression =
        target.aggregation === 'count'
            ? sql<number>`count(*)`
            : target.aggregation === 'average'
              ? sql<number>`avg(${metric}::numeric)`
              : sql<number>`sum(${metric}::numeric)`;
    return reader
        .select({ date: wasteSubmissions.date, value: expression, count: sql<number>`count(*)`, measured: sql<number>`count(${metric})` })
        .from(wasteSubmissions)
        .where(filters)
        .groupBy(wasteSubmissions.date)
        .orderBy(wasteSubmissions.date);
}

export async function listReportYears(minYear: number, maxYear: number) {
    const year = sql<number>`extract(year from ${wasteSubmissions.date})::integer`;
    const rows = await db
        .selectDistinct({ year })
        .from(wasteSubmissions)
        .where(
            and(
                eq(wasteSubmissions.status, 'Approved'),
                gte(wasteSubmissions.date, minYear + '-01-01'),
                lt(wasteSubmissions.date, maxYear + 1 + '-01-01'),
            ),
        )
        .orderBy(desc(year));
    return rows.map((row) => row.year);
}

export function getReportPage(tx: Transaction, year: number, pageSize: number, cursor?: string) {
    return tx
        .select({
            id: wasteSubmissions.id,
            date: wasteSubmissions.date,
            wasteSeparatedCollected: wasteSubmissions.wasteSeparatedCollected,
            textileWasteRecycledReused: wasteSubmissions.textileWasteRecycledReused,
            greenWasteCompostOpenAir: wasteSubmissions.greenWasteCompostOpenAir,
            foodWasteAnaerobicDigestion: wasteSubmissions.foodWasteAnaerobicDigestion,
            foodWasteCompostOpenAir: wasteSubmissions.foodWasteCompostOpenAir,
        })
        .from(wasteSubmissions)
        .where(
            and(
                eq(wasteSubmissions.status, 'Approved'),
                gte(wasteSubmissions.date, year + '-01-01'),
                lt(wasteSubmissions.date, year + 1 + '-01-01'),
                cursor ? gt(wasteSubmissions.id, cursor) : undefined,
            ),
        )
        .orderBy(wasteSubmissions.id)
        .limit(pageSize);
}

export function withReportSnapshot<T>(read: (tx: Transaction) => Promise<T>) {
    return db.transaction(
        async (tx) => {
            await tx.execute(sql.raw("SET LOCAL statement_timeout = '15s'"));
            return read(tx);
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
    );
}

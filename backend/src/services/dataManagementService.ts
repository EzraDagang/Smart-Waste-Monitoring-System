import {db, supabaseClient} from "../config/databaseConnection.js";
import {and, eq, getTableColumns, inArray, sql} from "drizzle-orm";
import {collectionPoint, wasteColumns, wasteSubmissions} from "../db/schema.js";
import AuditService from "./auditService.js";
import type {WasteSubmission} from "../types/wasteSubmission.js";
import {LogLevels, logService} from "../utils/logger.js";
import AIService from "./AIService.js";
import {ApplicationError} from "../utils/applicationError.js";
import {NumberUtils} from "../utils/numberUtils.js";
import {normalizeMainDisposalMethod} from "../utils/normalizeMainDisposalMethod.js";
import submissionAnomalyService from "./submissionAnomalyService.js";
import {applyFilters, type Filter} from "../utils/filter.js";
import {applyPagination, type PaginatedData} from "../utils/pagination.js";
import type { WasteWeightInputs } from '../utils/wasteWeights.js';
import { deriveWasteWeights, wasteInputKeys, weightToHundredths } from '../utils/wasteWeights.js';
import { dashboardBreakdowns, dashboardCategoryKeys, defaultDashboardCategories } from '../types/dashboardSummary.js';
import type { DashboardCategoryKey, DashboardMonth, DashboardSummary, DashboardTab } from '../types/dashboardSummary.js';

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("DataManagementService", method, level, message, data)
};

class DataManagementService {
    async getAllData(page?: number, pageSize?: number, filters?: Filter[]) {
        log('getAllData', LogLevels.DEBUG, `Fetching approved data ${page ? '(Page: ' + page + ', Size: ' + pageSize + ')' : 'all'}`);
        
        let query = supabaseClient
            .from('waste_submissions')
            .select('*', { count: 'exact' })
            .eq('status', 'Approved')
            .order('date', { ascending: false })
            .order('id', { ascending: false });

        query = applyFilters(query, filters, {
            exactFields: ['id', "collection_point_id", "data_resource"]
        })

        query = applyPagination(query, page, pageSize);

        const { data, error, count } = await query;
        
        if (error) {
            log('getAllData', LogLevels.ERROR, 'Error fetching data', error);
            throw error;
        }
        log('getAllData', LogLevels.DEBUG, 'Successfully fetched data', { count: data?.length, total: count });
        return {data, total: count || 0 } as PaginatedData<WasteSubmission>;
    }

    async addData(newData: WasteSubmission | WasteSubmission[] , performedBy: string = 'System') {
        const dataArray = Array.isArray(newData) ? newData : [newData];

        if (dataArray.length === 0) {
            throw new ApplicationError(
                "VALIDATION_ERROR",
                "At least one submission is required",
                400
            );
        }

        const processedData = dataArray.map((data) => ({
            ...data,
            ...('main_disposal_method' in data
                ? { main_disposal_method: normalizeMainDisposalMethod(data.main_disposal_method) }
                : {}),
            submitted_by: performedBy || 'System',
            status: data.status || 'Approved'
        }));

        log('addData', LogLevels.DEBUG, 'Adding new data', JSON.stringify(processedData));

        // Transaction: insert data + audit log atomically
        const insertedData = await db.transaction(async (tx) => {
            // Preserve every supplied field, including fields present only in later rows.
            const columns = [...new Set(processedData.flatMap(record => Object.keys(record)))];
            const schemaColumns = new Set(
                Object.values(getTableColumns(wasteSubmissions)).map(column => column.name)
            );
            const dynamicColumns = columns.filter(column => !schemaColumns.has(column));

            // Dynamic columns are not represented by the static Drizzle schema.
            // Validate their physical names using the same table resolution as the INSERT.
            if (dynamicColumns.length > 0) {
                const columnRows = await tx.execute(sql`
                    SELECT attname AS column_name
                    FROM pg_catalog.pg_attribute
                    WHERE attrelid = 'waste_submissions'::regclass
                      AND attnum > 0
                      AND NOT attisdropped
                      AND attname IN (${sql.join(dynamicColumns.map(column => sql`${column}`), sql`, `)})
                `);
                const validColumns = new Set(
                    (columnRows as unknown as { column_name: string }[]).map(column => column.column_name)
                );
                const unknownColumns = dynamicColumns.filter(column => !validColumns.has(column));
                if (unknownColumns.length > 0) {
                    throw new ApplicationError(
                        "VALIDATION_ERROR",
                        `Unknown submission columns: ${unknownColumns.join(', ')}`,
                        400
                    );
                }
            }

            const columnList = sql.join(columns.map(column => sql.identifier(column)), sql`, `);
            const valueRows = processedData.map((record) => {
                const rowValues = columns.map(column => {
                    const value = (record as Record<string, unknown>)[column];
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

            if (!inserted || inserted.length === 0) {
                throw new ApplicationError("INSERT_FAILED", "Unexpected error occurred when inserting data", 500);
            }

            // 2. Insert audit log within the same transaction
            const ids = inserted.map((d: any) => d.id);
            await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'INSERT',
                record_id: ids
            }, tx);

            return inserted;
        });

        log('addData', LogLevels.DEBUG, 'Successfully added data', { id: insertedData[0]?.id });

        // AI analysis and anomaly inserts are intentionally OUTSIDE the transaction
        const analyzationResult = await AIService.analyzeData(insertedData);
        for (const d of insertedData) {
            const r = analyzationResult.find((a: any) => a.id === d.id);
            if (r?.is_anomaly) {
                (d as any).is_anomaly = true;
                (d as any).anomaly_reason = r.anomalies.map((a: any) => a.reason).join(', ');
                log('addData', LogLevels.WARN, `Anomaly detected for record ${d.id}`, { anomalies: r.anomalies });

                for (const anomaly of r.anomalies) {
                    await submissionAnomalyService.insert({
                        submission_id: d.id,
                        column_name: anomaly.column,
                        status: 'ACTIVE',
                        reason: anomaly.reason
                    });
                }
            }
        }

        return insertedData;
    }

    async updateData(id: string, updatedData: Partial<WasteSubmission>, performedBy: string = 'System') {
        log('updateData', LogLevels.DEBUG, `Updating data for id: ${id}`, updatedData);

        // 1. Fetch old data (outside TX)
        const oldResult = await db.execute(sql`
            SELECT * FROM waste_submissions WHERE id = ${id} LIMIT 1
        `);
        const oldData = (oldResult as unknown as Record<string, any>[])[0];

        if (!oldData) {
            throw new ApplicationError("NOT_FOUND", "Record not found", 404);
        }

        const updatePayload: any = { updated_at: new Date().toISOString() };
        const fieldKeys = Object.keys(updatedData).filter(key =>
            key !== 'id' && key !== 'created_at' && key !== 'updated_at'
        );
        if (fieldKeys.length === 0) {
            log('updateData', LogLevels.DEBUG, `No changes detected for id: ${id}, skipping update`);
            return oldData;
        }

        const columnRows = await db.select({
            columnName: wasteColumns.columnName,
            label: wasteColumns.label,
            type: wasteColumns.type,
        }).from(wasteColumns).where(
            inArray(wasteColumns.columnName, fieldKeys)
        );

        const columnMap = new Map(columnRows.map(row => [row.columnName, row]));
        const changedKeys: string[] = [];

        for (const key of fieldKeys) {
            const value = key === 'main_disposal_method'
                ? normalizeMainDisposalMethod(updatedData.main_disposal_method)
                : (updatedData as Record<string, unknown>)[key];
            const type = columnMap.get(key)?.type;
            let same = oldData[key] === value;
            if (!same && (type === 'numeric' || type === 'integer')) {
                if (type === 'integer' && !Number.isSafeInteger(NumberUtils.toNumber(value))) {
                    throw new ApplicationError('VALIDATION_ERROR', `Invalid integer value for ${key}`, 400);
                }
                same = NumberUtils.equalsNotTypeSensitive(oldData[key], value);
            }
            if (same) continue;
            log("updateData", LogLevels.DEBUG, `These value changed ${typeof oldData[key]} ${oldData[key]}, ${typeof value} ${value}`, {
                same,
                type,
                key
            })
            updatePayload[key] = value;
            changedKeys.push(key);
        }

        if (changedKeys.length === 0) {
            log('updateData', LogLevels.DEBUG, `No changes detected for id: ${id}, skipping update`);
            return oldData;
        }

        // Resolve audit labels before opening the transaction; the update still stores IDs.
        const collectionPointLabels = new Map<string, string>();
        if (changedKeys.includes('collection_point_id')) {
            const pointIds = [oldData.collection_point_id, updatePayload.collection_point_id]
                .map(value => Number(value))
                .filter(value => Number.isSafeInteger(value) && value > 0);
            if (pointIds.length > 0) {
                const points = await db.select({
                    id: collectionPoint.id,
                    label: collectionPoint.label,
                }).from(collectionPoint).where(inArray(collectionPoint.id, [...new Set(pointIds)]));
                points.forEach(point => collectionPointLabels.set(String(point.id), point.label));
            }
        }

        const auditValue = (key: string, value: unknown) =>
            key === 'collection_point_id' && value != null
                ? collectionPointLabels.get(String(value)) ?? value
                : value ?? null;

        // 3. Construct audit data objects containing ONLY changed fields
        const oldDataForAudit: Record<string, any> = {};
        const newDataForAudit: Record<string, any> = {};

        for (const key of changedKeys) {
            const label = columnMap.get(key)?.label || key;
            oldDataForAudit[label] = auditValue(key, oldData[key]);
            newDataForAudit[label] = auditValue(key, updatePayload[key]);
        }

        // 3. Keep ONLY atomic mutations inside the transaction (2 queries total)
        const result = await db.transaction(async (tx) => {
            const updateKeys = Object.keys(updatePayload);

            const setClause = sql.join(
                updateKeys.map(key => {
                    const column = sql.raw(`"${key}"`);
                    return sql`${column} = ${updatePayload[key]}`;
                }),
                sql`, `
            );

            const updateResult = await tx.execute(sql`
            UPDATE waste_submissions
            SET ${setClause}
            WHERE id = ${id}
            RETURNING *
            `);

            const updated = (updateResult as unknown as Record<string, any>[])[0];

            if (!updated) {
                throw new ApplicationError("UPDATE_FAILED", `Error updating data for id: ${id}`, 500);
            }

            // Single audit log insert
            await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'UPDATE',
                record_id: id,
                old_data: oldDataForAudit,
                new_data: newDataForAudit
            }, tx);

            return updated;
        });

        log('updateData', LogLevels.DEBUG, `Successfully updated data for id: ${id}`);
        return result;
    }

    async addColumn(colLabel: string, colType: string, defaultVal: string, performedBy: string, unit?: unknown){
        if (unit !== undefined && (typeof unit !== 'string' || unit.trim().length > 20)) {
            throw new ApplicationError("VALIDATION_ERROR", "Unit must be a string of at most 20 characters", 400);
        }
        const normalizedUnit = typeof unit === 'string' ? unit.trim() : '';
        const toSnakeCase = (colLabel: string) => {
            return colLabel
                .trim()
                .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
                .replace(/[\s\-_]+/g, '_')
                .replace(/[^\w]/g, '')
                .toLowerCase();
        }

        const colName = toSnakeCase(colLabel);
        const defaultValueFormatted = defaultVal?.trim() ? defaultVal : null; // Fixes $3

        // Check (outside transaction) for an inactive column with the same label
        const inactiveColumn = await db.select()
            .from(wasteColumns)
            .where(and(
                eq(wasteColumns.label, colLabel),
                eq(wasteColumns.isActive, false)
            ))
            .limit(1);

        if (inactiveColumn.length > 0) {
            throw new ApplicationError("VALIDATION_ERROR", "A column with the same name is recoverable", 400);
        }

        // Transaction: RPC + audit log atomically
        await db.transaction(async (tx) => {
            // 1. Call RPC to add column
            await tx.execute(sql`
                SELECT add_waste_data_column(
                    ${colName}::text,
                    ${colType}::text,
                    ${defaultValueFormatted}::text,
                    ${colLabel}::text
                )
            `);

            // The database function creates the metadata row; set its unit in the same transaction.
            const updatedColumns = await tx.execute(sql`
                UPDATE waste_columns SET unit = ${normalizedUnit}
                WHERE column_name = ${colName}
                RETURNING column_name
            `);
            if (!updatedColumns || (updatedColumns as unknown as unknown[]).length === 0) {
                throw new ApplicationError("INSERT_FAILED", "Column metadata was not created", 500);
            }

            // 2. Insert audit log within the same transaction
            await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'ADD COLUMN',
                record_id: colLabel
            }, tx);
        });

        log("addColumn", LogLevels.INFO, "Successfully added a new column with name: " + colName + ", type: " + colType)
    }

    async dropAllowedColumn(colName: string, performedBy: string){
        // Transaction: update column + audit log atomically
        await db.transaction(async (tx) => {
            // 1. Deactivate the column
            const result = await tx.update(wasteColumns)
                .set({ isActive: false, deactivatedAt: new Date() })
                .where(sql`${wasteColumns.columnName} = ${colName}`)
                .returning({ label: wasteColumns.label });

            if (!result || result.length === 0) {
                throw new ApplicationError("NOT_FOUND", `Column with name: ${colName} not found`, 404);
            }

            // 2. Insert audit log within the same transaction
            await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'DROP COLUMN',
                record_id: result[0]?.label ?? ''
            }, tx);
        });

        log("dropAllowedColumn", LogLevels.INFO, "Successfully dropped a column with name: " + colName);
    }

    async deleteData(id: string, performedBy: string = 'System') {
        log('deleteData', LogLevels.DEBUG, `Deleting data for id: ${id}`);

        // Delete, audit and recovery copy either all commit or all roll back.
        await db.transaction(async (tx) => {
            const deletedRows = await tx.execute(sql`
                DELETE FROM waste_submissions WHERE id = ${id}
                RETURNING *
            `);
            const itemToDelete = (deletedRows as unknown as Record<string, any>[])[0];

            if (!itemToDelete) {
                throw new ApplicationError("NOT_FOUND", "Item not found", 404);
            }

            const auditLog = await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'DELETE',
                record_id: itemToDelete.id,
            }, tx);

            const recoveryColumns = Object.keys(itemToDelete);
            const recoveryColumnList = sql.join(recoveryColumns.map(column => sql.identifier(column)), sql`, `);
            const recoveryValues = recoveryColumns.map(column => sql`${itemToDelete[column]}`);

            await tx.execute(sql`
                INSERT INTO waste_submissions_recovery (${recoveryColumnList}, delete_log_id)
                VALUES (${sql.join(recoveryValues, sql`, `)}, ${auditLog.id})
            `);

        });

        log('deleteData', LogLevels.DEBUG, `Successfully deleted data for id: ${id}`);
        return true;
    }

    async deleteMultipleData(ids: string[], performedBy: string = 'System') {
        if (!ids || ids.length === 0) {
            log('deleteMultipleData', LogLevels.DEBUG, 'Empty ids array provided, skipping deletion');
            return true;
        }

        log('deleteMultipleData', LogLevels.DEBUG, `Deleting data for ids: ${ids.join(', ')}`);

        await db.transaction(async (tx) => {
            const deletedRows = await tx.execute(sql`
                DELETE FROM waste_submissions
                WHERE id IN (${sql.join(ids.map(id => sql`${id}`), sql`, `)})
                RETURNING *
            `);
            const itemsToDelete = deletedRows as unknown as Record<string, any>[];

            if (itemsToDelete.length === 0) {
                throw new ApplicationError("NOT_FOUND", "No items found to delete", 404);
            }

            const auditLog = await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'DELETE',
                record_id: itemsToDelete.map(item => item.id),
            }, tx);

            for (const item of itemsToDelete) {
                const recoveryColumns = Object.keys(item);
                const recoveryColumnList = sql.join(recoveryColumns.map(column => sql.identifier(column)), sql`, `);
                const recoveryValues = recoveryColumns.map(column => sql`${item[column]}`);

                await tx.execute(sql`
                    INSERT INTO waste_submissions_recovery (${recoveryColumnList}, delete_log_id)
                    VALUES (${sql.join(recoveryValues, sql`, `)}, ${auditLog.id})
                `);
            }

        });

        log('deleteMultipleData', LogLevels.DEBUG, `Successfully deleted data for ids: ${ids.join(', ')}`);
        return true;
    }

    async getSummaryByYear(year: string, requestedCategories?: string[], requestedBreakdowns?: unknown): Promise<DashboardSummary> {
        if (!/^\d{4}$/.test(year) || Number(year) < 1) {
            throw new ApplicationError('VALIDATION_ERROR', 'A valid four-digit year is required', 400);
        }
        const categories = [...new Set(requestedCategories ?? defaultDashboardCategories)];
        if (categories.some(key => !dashboardCategoryKeys.includes(key as DashboardCategoryKey))) {
            throw new ApplicationError('VALIDATION_ERROR', 'Unknown dashboard category', 400);
        }
        const selected = categories as DashboardCategoryKey[];
        const breakdownSelections = { ...dashboardBreakdowns };
        if (requestedBreakdowns !== undefined) {
            if (!requestedBreakdowns || typeof requestedBreakdowns !== 'object' || Array.isArray(requestedBreakdowns)) {
                throw new ApplicationError('VALIDATION_ERROR', 'Invalid dashboard breakdown selection', 400);
            }
            for (const [tab, keys] of Object.entries(requestedBreakdowns)) {
                if (!Object.hasOwn(dashboardBreakdowns, tab) || !Array.isArray(keys) ||
                    keys.some(key => !dashboardBreakdowns[tab as DashboardTab].includes(key) && !(tab === 'diversion' && key === 'foodWaste'))) {
                    throw new ApplicationError('VALIDATION_ERROR', 'Invalid dashboard breakdown categories', 400);
                }
                const categories = (keys as DashboardCategoryKey[]).flatMap((key): DashboardCategoryKey[] =>
                    tab === 'diversion' && key === 'foodWaste' ? ['foodWasteAnaerobic', 'foodWasteOpenAir'] : [key]);
                breakdownSelections[tab as DashboardTab] = [...new Set(categories)];
            }
        }
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
            'July', 'August', 'September', 'October', 'November', 'December'];
        // Accumulate hundredths, converting to kilograms once at the response boundary.
        const months = monthNames.map((month, monthIndex) => ({
            month, monthIndex, foodWaste: 0, greenWaste: 0, textileWaste: 0, recyclables: 0,
            greenWasteOpenAir: 0, foodWasteAnaerobic: 0, foodWasteOpenAir: 0,
            wetWaste: 0, dryWaste: 0, wasteComposted: 0, wasteToLandfill: 0, totalWeight: 0,
        }));
        const pageSize = 500;
        for (let offset = 0; ; offset += pageSize) {
            const { data, error } = await supabaseClient.from('waste_submissions')
                .select(['id', 'date', ...wasteInputKeys].join(','))
                .eq('status', 'Approved').gte('date', `${year}-01-01`).lte('date', `${year}-12-31`)
                .order('id', { ascending: true }).range(offset, offset + pageSize - 1)
                .returns<(WasteWeightInputs & { date: string })[]>();
            if (error) throw error;
            for (const entry of data ?? []) {
                const date = new Date(entry.date);
                if (Number.isNaN(date.getTime())) continue;
                const month = months[date.getUTCMonth()]!;
                const derived = deriveWasteWeights(entry);
                const input = derived.inputs;
                const values = {
                    foodWaste: derived.aerobic_composting + derived.anaerobic_composting,
                    greenWaste: input.green_waste_compost_open_air,
                    textileWaste: input.textile_waste_recycled_reused,
                    recyclables: input.waste_separated_collected,
                    greenWasteOpenAir: input.green_waste_compost_open_air,
                    foodWasteAnaerobic: derived.anaerobic_composting,
                    foodWasteOpenAir: derived.aerobic_composting,
                    wetWaste: input.wet_waste_mix, dryWaste: input.dry_waste_landscape,
                    wasteComposted: derived.waste_composted, wasteToLandfill: derived.waste_to_landfill,
                };
                for (const key of Object.keys(values) as (keyof typeof values)[]) {
                    month[key] += weightToHundredths(values[key]);
                    if (!Number.isSafeInteger(month[key])) throw new ApplicationError('VALIDATION_ERROR', 'Waste total is outside the supported range', 400);
                }
            }
            if (!data || data.length < pageSize) break;
        }
        const annualHundredths = Object.fromEntries(dashboardCategoryKeys.map(key => [key,
            months.reduce((sum, month) => sum + month[key], 0)])) as Record<DashboardCategoryKey, number>;
        const sumSelected = (values: Record<DashboardCategoryKey, number>, keys: DashboardCategoryKey[]) => {
            const total = keys.reduce((sum, key) => sum + values[key], 0);
            if (!Number.isSafeInteger(total)) throw new ApplicationError('VALIDATION_ERROR', 'Waste total is outside the supported range', 400);
            return total / 100;
        };
        const breakdowns = Object.fromEntries(Object.entries(breakdownSelections).map(([tab, keys]) => [tab, {
            monthlyTotals: months.map(month => sumSelected(month, keys)),
            grandTotal: sumSelected(annualHundredths, keys),
        }])) as DashboardSummary['breakdowns'];
        const categoryTotals = Object.fromEntries(dashboardCategoryKeys.map(key => [key,
            sumSelected(annualHundredths, [key])])) as Record<DashboardCategoryKey, number>;
        const totals = {
            categories: Object.fromEntries(selected.map(key => [key, categoryTotals[key]])),
            grandTotal: sumSelected(annualHundredths, selected),
        };
        for (const month of months) {
            // Legacy selected total remains available for existing API consumers.
            const totalWeight = sumSelected(month, selected);
            for (const key of Object.keys(month) as (keyof DashboardMonth)[]) {
                if (key !== 'month' && key !== 'monthIndex' && key !== 'totalWeight') month[key] /= 100;
            }
            month.totalWeight = totalWeight;
        }
        return { months, totals, categoryTotals, breakdowns };
    }
}

export default new DataManagementService();

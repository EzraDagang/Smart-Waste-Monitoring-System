import {supabaseClient, db} from "../config/databaseConnection.js";
import { sql } from "drizzle-orm";
import crypto from "crypto";
import AuditService from "./auditService.js";
import type {WasteSubmission} from "../types/wasteSubmission.js";
import {LogLevels, logService} from "../utils/logger.js";
import AIService from "./AIService.js";
import {ApplicationError} from "../utils/applicationError.js";
import submissionAnomalyService from "./submissionAnomalyService.js";

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("DataManagementService", method, level, message, data)
};

class DataManagementService {
    async getAllData(page?: number, pageSize?: number, filters?: { field: string, operator: string, value: any }[]) {
        log('getAllData', LogLevels.DEBUG, `Fetching approved data ${page ? '(Page: ' + page + ', Size: ' + pageSize + ')' : 'all'}`);
        
        let query = supabaseClient
            .from('waste_submissions')
            .select('*', { count: 'exact' })
            .eq('status', 'Approved')
            .order('date', { ascending: false });

        if (filters && filters.length > 0) {
            filters.forEach(f => {
                if (!f.field || !f.value) return;
                
                // Handle ID field separately for exact match (UUID compatibility)
                if (f.field === 'id') {
                    query = query.eq('id', f.value);
                    return;
                }

                // Determine if it's a numeric field or text field to apply correct Supabase filter
                const isComparable = !!f.operator;
                
                if (isComparable) {
                    if (f.operator === '>') query = query.gt(f.field, f.value);
                    else if (f.operator === '<') query = query.lt(f.field, f.value);
                    else if (f.operator === '=') query = query.eq(f.field, f.value);
                } else if (f.field === 'date') {
                    if (f.operator === '>') query = query.gt('date', f.value);
                    else if (f.operator === '<') query = query.lt('date', f.value);
                    else if (f.operator === '=') query = query.eq('date', f.value);
                } else if(f.value=="true" || f.value == "false"){
                    const isTrue = f.value == "true";
                    query = query.eq(f.field, isTrue);
                }
                else {
                    // For other text fields, we use partial match (ilike)
                    query = query.ilike(f.field, `%${f.value}%`);
                }
            });
        }

        if (page !== undefined && pageSize !== undefined) {
            const from = (page - 1) * pageSize;
            const to = from + pageSize - 1;
            query = query.range(from, to);
        }

        const { data, error, count } = await query;
        
        if (error) {
            log('getAllData', LogLevels.ERROR, 'Error fetching data', error);
            throw error;
        }
        log('getAllData', LogLevels.DEBUG, 'Successfully fetched data', { count: data?.length, total: count });
        return { data, total: count || 0 };
    }

    async addData(newData: WasteSubmission | WasteSubmission[] , performedBy: string = 'System') {
        const dataArray = Array.isArray(newData) ? newData : [newData];

        const processedData = dataArray.map((data) => ({
            ...data,
            submitted_by: performedBy || 'System',
            status: data.status || 'Approved'
        }));

        log('addData', LogLevels.DEBUG, 'Adding new data', JSON.stringify(processedData));

        // Transaction: insert data + audit log atomically
        const insertedData = await db.transaction(async (tx) => {
            // 1. Insert into waste_submissions using raw SQL (supports dynamic columns)
            const columns = Object.keys(processedData[0] as any);
            const columnList = columns.map(c => `"${c}"`).join(', ');

            // Build parameterized VALUES for batch insert
            const allValues: any[] = [];
            const valueRows = processedData.map((record, i) => {
                const rowValues = columns.map((col, j) => {
                    allValues.push((record as any)[col]);
                    return `$${i * columns.length + j + 1}`;
                });
                return `(${rowValues.join(', ')})`;
            }).join(', ');

            const result = await tx.execute(sql`
                INSERT INTO waste_submissions (${sql.raw(columnList)})
                VALUES ${sql.raw(valueRows)}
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
            if (r && r.is_anomaly) {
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
        
        // TC-24: Fetch old data for comparison
        const { data: oldData, error: fetchError } = await supabaseClient
            .from('waste_submissions')
            .select('*')
            .eq('id', id)
            .single();

        // TC-28: Handle old record fetch error properly
        if (fetchError || !oldData) {
            log('updateData', LogLevels.ERROR, `Error fetching old data for id: ${id}`, fetchError);
            throw fetchError || new ApplicationError("NOT_FOUND", "Record not found", 404);
        }

        updatedData.updated_at = new Date();

        // TC-26: Check if any fields actually changed (excluding updated_at)
        const hasChanges = Object.keys(updatedData).some(
            key => key !== "updated_at" && oldData[key as keyof WasteSubmission] !== updatedData[key as keyof WasteSubmission]
        );

        // TC-26: Skip update entirely if no changes
        if (!hasChanges) {
            log('updateData', LogLevels.DEBUG, `No changes detected for id: ${id}, skipping update`);
            return oldData;
        }

        const { data, error } = await supabaseClient
            .from('waste_submissions')
            .update(updatedData)
            .eq('id', id)
            .select();

        if (error) {
            log('updateData', LogLevels.ERROR, `Error updating data for id: ${id}`, error);
            throw error;
        }

        // Construct old_data and new_data for audit log with changed fields only
        const oldDataForAudit: any = {};
        const newDataForAudit: any = {};
        
        for (const key in updatedData) {
            const typedKey = key as keyof WasteSubmission;

            // Only compare and log if the value actually changed
            if (oldData[typedKey] !== updatedData[typedKey] && typedKey != "updated_at") {
                const { data, error } = await supabaseClient
                    .from("waste_columns")
                    .select('label')
                    .eq('column_name', typedKey)
                    .single();

                if (error) {
                    log('updateData', LogLevels.ERROR, `Error fetching column label: ${key}`, error);
                    throw error;
                }
                oldDataForAudit[data.label] = oldData[typedKey];
                newDataForAudit[data.label] = updatedData[typedKey];
            }
        }

        await AuditService.logAction({
            performed_by: performedBy,
            action_type: 'UPDATE',
            record_id: id,
            old_data: oldDataForAudit,
            new_data: newDataForAudit
        });

        log('updateData', LogLevels.DEBUG, `Successfully updated data for id: ${id}`);
        return data ? data[0] : null;
    }

    async addColumn(colLabel: string, colType: string, defaultVal: string, performedBy: string){
        // Change the label to appropriate format for db column name
        const toSnakeCase = (colLabel: string) => {
            return colLabel
                .trim()
                .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
                .replace(/[\s\-_]+/g, '_')
                .replace(/[^\w]/g, '')
                .toLowerCase();
        }

        const colName = toSnakeCase(colLabel);

        const {error} = await supabaseClient.rpc("add_waste_data_column", {
            col_name: colName,
            col_type: colType,
            default_val: defaultVal,
            col_label: colLabel
        })

        const handleAddColumnError = async (err: any) => {
            const errorCode = err.code || err.cause?.code;
            if(errorCode != "23505")
                throw err

            const {data, error} = await supabaseClient
                .from("waste_columns")
                .select()
                .eq("column_name", colName)
                .single()

            if(error){
                log("handleAddColumnError", LogLevels.WARN, "Failed to fetch existing column")
                throw err
            }

            if(data.is_active)
                throw err

            // TC-34: Error message matches test case specification
            throw new ApplicationError("VALIDATION_ERROR", "Column with the same name is recoverable", 400)
        }

        if(error){
            log("addColumn", LogLevels.ERROR, "Failed to add a new column with name: " + colName + ", type: " + colType, error);
            await handleAddColumnError(error)
        }

        log("addColumn", LogLevels.INFO, "Successfully added a new column with name: " + colName + ", type: " + colType)

        await AuditService.logAction({
            performed_by: performedBy,
            action_type: 'ADD COLUMN',
            new_data: { column_name: colName, column_type: colType }
        });
    }

    async dropAllowedColumn(colName: string, performedBy: string){

        const {data, error} = await supabaseClient
            .from("waste_columns")
            .update({
                is_active: false,
                deactivated_at: new Date()
            })
            .eq('column_name', colName)
            .select('label')
            .single()

        if(error){
            log("dropAllowedColumn", LogLevels.ERROR, "Failed to drop a column with name: " + colName);
            throw error
        }

        log("dropAllowedColumn", LogLevels.INFO, "Successfully dropped a column with name: " + colName);

        await AuditService.logAction({
            performed_by: performedBy,
            action_type: 'DROP COLUMN',
            record_id: data.label
        });
    }

    async deleteData(id: string, performedBy: string = 'System') {
        log('deleteData', LogLevels.DEBUG, `Deleting data for id: ${id}`);

        // 1. Fetch item to be deleted
        const { data: itemToDelete, error: fetchError } = await supabaseClient
            .from('waste_submissions')
            .select('*')
            .eq('id', id)
            .single();
        if (fetchError || !itemToDelete) {
            log('deleteData', LogLevels.ERROR, `Error fetching item to delete for id: ${id}`, fetchError);
            throw fetchError || new Error('Item not found');
        }

        // Pre-generate delete_log_id so recovery table can reference it
        const deleteLogId = crypto.randomUUID();

        // 2. Insert into recovery table (temporary storage for deleted records)
        const { error: recoveryError } = await supabaseClient
            .from('waste_submissions_recovery')
            .insert([{...itemToDelete, delete_log_id: deleteLogId}]);

        if (recoveryError) {
            log('deleteData', LogLevels.ERROR, `Error moving data to recovery for id: ${id}`, recoveryError);
            throw recoveryError;
        }

        // 3. Delete from main table
        const { error: deleteError } = await supabaseClient
            .from('waste_submissions')
            .delete()
            .eq('id', id);
        if (deleteError) {
            log('deleteData', LogLevels.ERROR, `Error deleting data for id: ${id}`, deleteError);
            throw deleteError;
        }

        // 4. Record action log LAST (only after everything succeeded)
        await AuditService.logAction({
            id: deleteLogId,
            performed_by: performedBy,
            action_type: 'DELETE',
            record_id: id,
        });

        log('deleteData', LogLevels.DEBUG, `Successfully deleted data for id: ${id}`);
        return true;
    }
    
    async deleteMultipleData(ids: string[], performedBy: string = 'System') {
        log('deleteMultipleData', LogLevels.DEBUG, `Deleting data for ids: ${ids.join(', ')}`);

        // TC-53: Handle empty array explicitly
        if (!ids || ids.length === 0) {
            log('deleteMultipleData', LogLevels.DEBUG, 'Empty ids array provided, skipping recovery insert');
            await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'DELETE',
                record_id: []
            });
            return true;
        }

        // 1. Fetch items to be deleted
        const { data: itemsToDelete, error: fetchError } = await supabaseClient
            .from('waste_submissions')
            .select('*')
            .in('id', ids);
        if (fetchError) {
            log('deleteMultipleData', LogLevels.ERROR, `Error fetching items to delete for ids: ${ids.join(', ')}`, fetchError);
            throw fetchError;
        }

        // Pre-generate delete_log_id
        const deleteLogId = crypto.randomUUID();

        // 2. Insert batch into recovery table (temporary storage for deleted records)
        const itemsWithLogId = itemsToDelete.map(item => ({ ...item, delete_log_id: deleteLogId }));
        const { error: recoveryError } = await supabaseClient
            .from('waste_submissions_recovery')
            .insert(itemsWithLogId);
        if (recoveryError) {
            log('deleteMultipleData', LogLevels.ERROR, `Error moving data to recovery for ids: ${ids.join(', ')}`, recoveryError);
            throw recoveryError;
        }

        // 3. Delete batch from main table
        const { error: deleteError } = await supabaseClient
            .from('waste_submissions')
            .delete()
            .in('id', ids);
        if (deleteError) {
            log('deleteMultipleData', LogLevels.ERROR, `Error deleting data for ids: ${ids.join(', ')}`, deleteError);
            throw deleteError;
        }

        // 4. Record action log LAST (only after everything succeeded)
        await AuditService.logAction({
            id: deleteLogId,
            performed_by: performedBy,
            action_type: 'DELETE',
            record_id: ids,
        });

        log('deleteMultipleData', LogLevels.DEBUG, `Successfully deleted data for ids: ${ids.join(', ')}`);
        return true;
    }

    async getSummaryByYear(year: string) {
        log('getSummaryByYear', LogLevels.DEBUG, `Generating summary for year: ${year}`);
        
        const { data, error } = await supabaseClient
            .from('waste_submissions')
            .select('*')
            .eq('status', 'Approved')
            .gte('date', `${year}-01-01`)
            .lte('date', `${year}-12-31`);

        if (error) {
            log('getSummaryByYear', LogLevels.ERROR, 'Error fetching summary data', error);
            throw error;
        }

        // Aggregate by Month only
        const monthNames = [
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December"
        ];
        
        const summary: Record<string, any> = {};

        // Initialize all 12 months
        monthNames.forEach((month, index) => {
            summary[month] = {
                month,
                monthIndex: index,
                foodWaste: 0,
                greenWaste: 0,
                textileWaste: 0,
                recyclables: 0,
                wetWaste: 0,
                dryWaste: 0,
                wasteComposted: 0,
                wasteToLandfill: 0,
                // Specific fields for Tab 2
                greenWasteOpenAir: 0,
                foodWasteAnaerobic: 0,
                foodWasteOpenAir: 0
            };
        });

        data.forEach(entry => {
            const date = new Date(entry.date);
            const monthIndex = date.getMonth();
            const key = monthNames[monthIndex];

            // @ts-ignore
            if (summary[key]) {
                // @ts-ignore
                summary[key].foodWaste += (parseFloat(entry.food_waste_compost_open_air) || 0) +
                                         (parseFloat(entry.food_waste_anaerobic_digestion) || 0);
                // @ts-ignore
                summary[key].greenWaste += (parseFloat(entry.green_waste_compost_open_air) || 0) +
                                          (parseFloat(entry.dry_waste_landscape) || 0);
                // @ts-ignore
                summary[key].textileWaste += parseFloat(entry.textile_waste_recycled_reused) || 0;
                // @ts-ignore
                summary[key].recyclables += parseFloat(entry.waste_separated_collected) || 0;
                
                // New metrics
                // @ts-ignore
                summary[key].wetWaste += parseFloat(entry.wet_waste_mix) || 0;
                // @ts-ignore
                summary[key].dryWaste += parseFloat(entry.dry_waste_landscape) || 0;
                // @ts-ignore
                summary[key].wasteComposted += parseFloat(entry.waste_composted) || 0;
                // @ts-ignore
                summary[key].wasteToLandfill += parseFloat(entry.waste_to_landfill) || 0;

                // Tab 2 Specific fields
                // @ts-ignore
                summary[key].greenWasteOpenAir += parseFloat(entry.green_waste_compost_open_air) || 0;
                // @ts-ignore
                summary[key].foodWasteAnaerobic += parseFloat(entry.food_waste_anaerobic_digestion) || 0;
                // @ts-ignore
                summary[key].foodWasteOpenAir += parseFloat(entry.food_waste_compost_open_air) || 0;
            }
        });

        // Convert to array and sort by month index
        return Object.values(summary).sort((a, b) => a.monthIndex - b.monthIndex);
    }
}

export default new DataManagementService();

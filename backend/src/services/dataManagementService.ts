import * as wasteSubmissionsRepository from '../repositories/wasteSubmissionsRepository.js';
import * as wasteSubmissionsRecoveryRepository from '../repositories/wasteSubmissionsRecoveryRepository.js';
import * as wasteColumnOperations from '../db/operations/wasteColumnOperations.js';
import * as wasteColumnsRepository from '../repositories/wasteColumnsRepository.js';
import {db} from "../config/databaseConnection.js";
import collectionRepository from "../repositories/collectionRepository.js";
import AuditService from "./auditService.js";
import type {WasteSubmission} from "../types/wasteSubmission.js";
import {LogLevels, logService} from "../utils/logger.js";
import AIService from "./AIService.js";
import {ApplicationError} from "../utils/applicationError.js";
import {NumberUtils} from "../utils/numberUtils.js";
import {normalizeMainDisposalMethod} from "../utils/normalizeMainDisposalMethod.js";
import submissionAnomalyService from "./submissionAnomalyService.js";
import type {SubmissionAnomaly} from "../types/submissionAnomaly.js";
import {type Filter} from "../utils/filter.js";
import {type PaginatedData} from "../utils/pagination.js";
import { deriveWasteWeights, weightToHundredths } from '../utils/wasteWeights.js';
import { dashboardBreakdowns, dashboardCategoryKeys, defaultDashboardCategories } from '../types/dashboardSummary.js';
import type { DashboardCategoryKey, DashboardMonth, DashboardSummary, DashboardTab } from '../types/dashboardSummary.js';

const log = (method: string, level: LogLevels, message: string, data?: any) => {
    logService("DataManagementService", method, level, message, data)
};

class DataManagementService {
    async getAllData(page?: number, pageSize?: number, filters?: Filter[]) {
        log('getAllData', LogLevels.DEBUG, `Fetching approved data ${page ? '(Page: ' + page + ', Size: ' + pageSize + ')' : 'all'}`);
        
        const { data, error, count } = await wasteSubmissionsRepository.listApproved(page, pageSize, filters);
        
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
            const inserted = await wasteSubmissionsRepository.insertApproved(tx, processedData);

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
        // The rows are already saved, so a failure here is logged and must not fail the request
        try {
            const analyzationResult = await AIService.analyzeData(insertedData);
            const anomalies: Partial<SubmissionAnomaly>[] = [];
            for (const d of insertedData) {
                const r = analyzationResult.find((a: any) => a.id === d.id);
                if (r?.is_anomaly) {
                    (d as any).is_anomaly = true;
                    (d as any).anomaly_reason = r.anomalies.map((a: any) => a.reason).join(', ');
                    log('addData', LogLevels.WARN, `Anomaly detected for record ${d.id}`, { anomalies: r.anomalies });

                    for (const anomaly of r.anomalies) {
                        anomalies.push({
                            submission_id: d.id,
                            column_name: anomaly.column ?? '',
                            status: 'ACTIVE',
                            reason: anomaly.reason
                        });
                    }
                }
            }
            await submissionAnomalyService.insertMany(anomalies);
        } catch (error) {
            log('addData', LogLevels.ERROR, 'Anomaly detection failed; submission was saved', error);
        }

        return insertedData;
    }

    async updateData(id: string, updatedData: Partial<WasteSubmission>, performedBy: string = 'System') {
        log('updateData', LogLevels.DEBUG, `Updating data for id: ${id}`, updatedData);

        // 1. Fetch old data (outside TX)
        const oldData = await wasteSubmissionsRepository.getRawById(id);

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

        const columnRows = await wasteColumnsRepository.getMetadata(fieldKeys);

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
                const points = await collectionRepository.getByIds([...new Set(pointIds)]);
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
            const updated = await wasteSubmissionsRepository.update(tx, id, updatePayload);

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
        const inactiveColumn = await wasteColumnsRepository.findInactiveByLabel(colLabel);

        if (inactiveColumn.length > 0) {
            throw new ApplicationError("VALIDATION_ERROR", "A column with the same name is recoverable", 400);
        }

        // Transaction: RPC + audit log atomically
        await db.transaction(async (tx) => {
            // 1. Call RPC to add column
            await wasteColumnOperations.addColumn(tx, colName, colType, defaultValueFormatted, colLabel);

            // The database function creates the metadata row; set its unit in the same transaction.
            const updatedColumns = await wasteColumnsRepository.setUnit(tx, colName, normalizedUnit);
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
            const result = await wasteColumnsRepository.deactivate(tx, colName);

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
            const itemToDelete = await wasteSubmissionsRepository.remove(tx, id);

            if (!itemToDelete) {
                throw new ApplicationError("NOT_FOUND", "Item not found", 404);
            }

            const auditLog = await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'DELETE',
                record_id: itemToDelete.id,
            }, tx);

            await wasteSubmissionsRecoveryRepository.insert(tx, itemToDelete, auditLog.id);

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
            const itemsToDelete = await wasteSubmissionsRepository.removeByIds(tx, ids);

            if (itemsToDelete.length === 0) {
                throw new ApplicationError("NOT_FOUND", "No items found to delete", 404);
            }

            const auditLog = await AuditService.logAction({
                performed_by: performedBy,
                action_type: 'DELETE',
                record_id: itemsToDelete.map(item => item.id),
            }, tx);

            for (const item of itemsToDelete) {
                await wasteSubmissionsRecoveryRepository.insert(tx, item, auditLog.id);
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
            const { data, error } = await wasteSubmissionsRepository.getDashboardPage(year, offset, pageSize);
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

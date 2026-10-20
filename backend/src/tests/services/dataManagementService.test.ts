import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'crypto';
import dataManagementService from '../../services/dataManagementService.js';
import AuditService from '../../services/auditService.js';
import AIService from '../../services/AIService.js';
import submissionAnomalyService from '../../services/submissionAnomalyService.js';

// Mock dependencies to isolate the unit under test
vi.mock('../../config/supabase.js', () => ({
    supabaseAdmin: {
        from: vi.fn(),
        rpc: vi.fn(),
    },
}));

vi.mock('../../services/auditService.js', () => ({
    default: {
        logAction: vi.fn().mockResolvedValue({ id: 'audit-uuid-1', action_type: 'DELETE' }),
    },
}));

vi.mock('../../services/AIService.js', () => ({
    default: {
        analyzeData: vi.fn().mockResolvedValue([]),
    },
}));    

vi.mock('../../services/submissionAnomalyService.js', () => ({
    default: {
        insert: vi.fn().mockResolvedValue({}),
    },
}));

vi.mock('../../utils/logger.js', () => ({
    logService: vi.fn(),
    LogLevels: {
        INFO: 'INFO',
        WARN: 'WARN',
        ERROR: 'ERROR',
        DEBUG: 'DEBUG',
    },
}));

// Mock crypto.randomUUID
vi.mock('crypto', () => ({
    default: {
        randomUUID: vi.fn().mockReturnValue('fixed-delete-log-uuid'),
    },
}));

import { supabaseClient } from '../../config/databaseConnection.js';
import type {WasteSubmission} from "../../types/wasteSubmission.js";

// Test Data Fixtures
const mockWasteSubmission = {
    id: 'waste-uuid-1',
    status: 'Approved',
    date: '2025-01-15',
    food_waste_compost_open_air: '10',
    food_waste_anaerobic_digestion: '5',
    green_waste_compost_open_air: '8',
    dry_waste_landscape: '3',
    textile_waste_recycled_reused: '2',
    waste_separated_collected: '15',
    wet_waste_mix: '7',
    waste_composted: '12',
    waste_to_landfill: '4',
    green_waste_open_air: '8',
    food_waste_anaerobic: '5',
    food_waste_open_air: '10',
};

const mockColumnLabel = {
    column_name: 'food_waste',
    label: 'Food Waste',
};

const supabaseAdminMock = vi.mocked(supabaseClient);

import { createChainableMock, resetAllMocks } from './helpers/supabaseMock.js';

describe('DataManagementService', () => {
    beforeEach(() => {
        resetAllMocks();
        vi.mocked(crypto.randomUUID).mockReturnValue('fixed-delete-log-uuid');
        vi.mocked(AIService.analyzeData).mockResolvedValue([]);
        vi.mocked(AuditService.logAction).mockResolvedValue({ id: 'audit-uuid-1', action_type: 'DELETE' } as any);
        vi.mocked(submissionAnomalyService.insert).mockResolvedValue({} as any);
    });

    // ============================================================
    // getAllData (TC-01 to TC-13, TC-63 to TC-65)
    // ============================================================
    describe('getAllData', () => {
        const createGetAllDataMock = (data: any[] = [], error: any = null, count: number = 0) => {
            const terminalValue = { data, error, count };
            return createChainableMock(terminalValue);
        };

        describe('Pagination Logic', () => {
            it('TC-01: Full approved dataset returned (no pagination)', async () => {
                const mockData = [mockWasteSubmission, { ...mockWasteSubmission, id: 'waste-uuid-2' }];
                const mockQuery = createGetAllDataMock(mockData, null, 2);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const result = await dataManagementService.getAllData();

                expect(result).toEqual({ data: mockData, total: 2 });
                expect(supabaseAdminMock.from).toHaveBeenCalledWith('waste_submissions');
                expect(mockQuery.eq).toHaveBeenCalledWith('status', 'Approved');
            });

            it('TC-02: Paginated subset returned (page=1, pageSize=10)', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const result = await dataManagementService.getAllData(1, 10);

                expect(result).toEqual({ data: mockData, total: 1 });
                expect(mockQuery.range).toHaveBeenCalledWith(0, 9);
            });

            it('TC-65: Negative pagination values handled', async () => {
                const mockQuery = createGetAllDataMock([], null, 0);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                await dataManagementService.getAllData(-1, -10);

                expect(mockQuery.range).toHaveBeenCalledWith(20, 9);
            });
        });

        describe('Filter Evaluation', () => {
            it('TC-03: Filtered by ID field (exact UUID match)', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const filters = [{ field: 'id', operator: '=', value: 'waste-uuid-1' }];
                await dataManagementService.getAllData(undefined, undefined, filters);

                expect(mockQuery.eq).toHaveBeenCalledWith('id', 'waste-uuid-1');
            });

            it('TC-04: Filtered by > operator', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const filters = [{ field: 'food_waste_compost_open_air', operator: '>', value: '5' }];
                await dataManagementService.getAllData(undefined, undefined, filters);

                expect(mockQuery.gt).toHaveBeenCalledWith('food_waste_compost_open_air', '5');
            });

            it('TC-05: Filtered by < operator', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const filters = [{ field: 'food_waste_compost_open_air', operator: '<', value: '100' }];
                await dataManagementService.getAllData(undefined, undefined, filters);

                expect(mockQuery.lt).toHaveBeenCalledWith('food_waste_compost_open_air', '100');
            });

            it('TC-06: Filtered by = operator', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const filters = [{ field: 'food_waste_compost_open_air', operator: '=', value: '10' }];
                await dataManagementService.getAllData(undefined, undefined, filters);

                expect(mockQuery.eq).toHaveBeenCalledWith('food_waste_compost_open_air', '10');
            });

            it('TC-07: Filtered by date condition', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const filters = [{ field: 'date', operator: '>', value: '2025-01-01' }];
                await dataManagementService.getAllData(undefined, undefined, filters);

                expect(mockQuery.gt).toHaveBeenCalledWith('date', '2025-01-01');
            });

            it('TC-08: Filtered by boolean match (string true/false)', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                // Without operator: boolean conversion happens
                const filters = [{ field: 'is_verified', operator: '', value: 'true' }];
                await dataManagementService.getAllData(undefined, undefined, filters);

                const eqCalls = mockQuery.eq.mock.calls;
                const booleanCall = eqCalls.find((call: any[]) => call[0] === 'is_verified');
                expect(booleanCall).toBeDefined();
                expect(booleanCall[1]).toBe(true);
            });

            it('TC-09: Filtered via ilike partial match', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const filters = [{ field: 'location', operator: '', value: 'Campus' }];
                await dataManagementService.getAllData(undefined, undefined, filters);

                expect(mockQuery.ilike).toHaveBeenCalledWith('location', '%Campus%');
            });

            it('TC-10: Filter skipped gracefully (missing field or value)', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const filters = [
                    { field: '', operator: '=', value: 'test' },
                    { field: 'location', operator: '=', value: '' },
                ];
                await dataManagementService.getAllData(undefined, undefined, filters);

                const eqCalls = mockQuery.eq.mock.calls;
                const filterEqCalls = eqCalls.filter((call: any[]) => call[0] !== 'status');
                expect(filterEqCalls).toHaveLength(0);
            });

            it('TC-11: Multi-filter query evaluated', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const filters = [
                    { field: 'food_waste_compost_open_air', operator: '>', value: '5' },
                    { field: 'location', operator: '', value: 'Campus' },
                ];
                await dataManagementService.getAllData(undefined, undefined, filters);

                expect(mockQuery.gt).toHaveBeenCalledWith('food_waste_compost_open_air', '5');
                expect(mockQuery.ilike).toHaveBeenCalledWith('location', '%Campus%');
            });
        });

        describe('Query Result Set', () => {
            it('TC-13: Empty array returned when no records match', async () => {
                const mockQuery = createGetAllDataMock([], null, 0);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const result = await dataManagementService.getAllData();

                expect(result).toEqual({ data: [], total: 0 });
            });
        });

        describe('Error Handling', () => {
            it('TC-12: Database exception thrown on query failure', async () => {
                const mockError = { code: 'PGRST100', message: 'Connection failed' };
                const mockQuery = createGetAllDataMock([], mockError, 0);
                mockQuery.then = (resolve: any, reject: any) => reject(mockError);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                await expect(dataManagementService.getAllData()).rejects.toEqual(mockError);
            });
        });

        describe('Edge Case Filter Handling', () => {
            it('TC-63: Filter with invalid operator is silently ignored', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const filters = [{ field: 'food_waste', operator: '!=', value: '10' }];
                const result = await dataManagementService.getAllData(undefined, undefined, filters);

                // Invalid operator: no gt/lt/eq/ilike called — filter is skipped entirely
                expect(mockQuery.gt).not.toHaveBeenCalled();
                expect(mockQuery.lt).not.toHaveBeenCalled();
                expect(mockQuery.ilike).not.toHaveBeenCalled();
                // Only the base eq for status should be present
                const eqCalls = mockQuery.eq.mock.calls;
                const filterEqCalls = eqCalls.filter((call: any[]) => call[0] !== 'status');
                expect(filterEqCalls).toHaveLength(0);
            });

            it('TC-64: Filter with actual boolean value (true/false) without operator', async () => {
                const mockData = [mockWasteSubmission];
                const mockQuery = createGetAllDataMock(mockData, null, 1);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                // Actual boolean true (not string) without operator
                // Code uses strict-ish check: f.value == "true" → true == "true" → false (boolean vs string)
                // So it falls through to ilike
                const filters = [{ field: 'is_verified', operator: '', value: true }];
                await dataManagementService.getAllData(undefined, undefined, filters);

                expect(mockQuery.ilike).toHaveBeenCalledWith('is_verified', '%true%');
            });
        });
    });

    // ============================================================
    // addData (TC-14 to TC-21, TC-66, TC-67)
    // ============================================================
    describe('addData', () => {
        const createAddDataMock = (data: any[] = [], error: any = null) => {
            const terminalValue = { data, error };
            const selectMock = vi.fn().mockReturnValue({ then: (resolve: any) => resolve(terminalValue) });
            const insertMock = vi.fn().mockReturnValue({ select: selectMock });
            return { insert: insertMock, select: selectMock };
        };

        describe('Input Data Format', () => {
            it('TC-14: Single object inserted successfully', async () => {
                const mockData = [{ ...mockWasteSubmission }];
                const mockQuery = createAddDataMock(mockData, null);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const result = await dataManagementService.addData(mockWasteSubmission);

                expect(result).toEqual(mockData);
                expect(AuditService.logAction).toHaveBeenCalledWith(
                    expect.objectContaining({ action_type: 'INSERT' })
                );
            });

            it('TC-15: Batch array inserted successfully', async () => {
                const mockData = [mockWasteSubmission, { ...mockWasteSubmission, id: 'waste-uuid-2' }];
                const mockQuery = createAddDataMock(mockData, null);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                const result = await dataManagementService.addData(mockData);

                expect(result).toEqual(mockData);
                expect(mockQuery.insert).toHaveBeenCalledWith(
                    expect.arrayContaining([
                        expect.objectContaining({ submitted_by: 'System', status: 'Approved' })
                    ])
                );
            });
        });

        describe('Default Value Handling', () => {
            it('TC-16: Defaults performedBy to System when omitted', async () => {
                const mockData = [{ ...mockWasteSubmission, submitted_by: 'System', status: 'Approved' }];
                const mockQuery = createAddDataMock(mockData, null);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                await dataManagementService.addData(mockWasteSubmission);

                expect(mockQuery.insert).toHaveBeenCalledWith(
                    expect.arrayContaining([
                        expect.objectContaining({ submitted_by: 'System' })
                    ])
                );
            });

            it('TC-17: Defaults status to Approved when omitted', async () => {
                const mockData = [{ ...mockWasteSubmission, status: 'Approved', submitted_by: 'System' }];
                const mockQuery = createAddDataMock(mockData, null);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                await dataManagementService.addData(mockWasteSubmission);

                expect(mockQuery.insert).toHaveBeenCalledWith(
                    expect.arrayContaining([
                        expect.objectContaining({ status: 'Approved' })
                    ])
                );
            });
        });

        describe('Audit Logging', () => {
            it('TC-19: Audit log recorded with INSERT action', async () => {
                const mockData = [{ ...mockWasteSubmission }];
                const mockQuery = createAddDataMock(mockData, null);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                await dataManagementService.addData(mockWasteSubmission);

                expect(AuditService.logAction).toHaveBeenCalledWith(
                    expect.objectContaining({
                        action_type: 'INSERT',
                        record_id: ['waste-uuid-1']
                    })
                );
            });
        });

        describe('AI Anomaly Detection', () => {
            it('TC-20: Anomaly records inserted when AI detects anomaly', async () => {
                const mockData = [{ ...mockWasteSubmission, id: 'waste-uuid-1' }];
                const mockQuery = createAddDataMock(mockData, null);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                vi.mocked(AIService.analyzeData).mockResolvedValue([
                    { id: 'waste-uuid-1', is_anomaly: true, anomalies: [{ column: 'food_waste', reason: 'Unusual value' }] }
                ] as any);

                await dataManagementService.addData(mockWasteSubmission);

                expect(submissionAnomalyService.insert).toHaveBeenCalledWith(
                    expect.objectContaining({
                        submission_id: 'waste-uuid-1',
                        column_name: 'food_waste',
                        status: 'ACTIVE',
                        reason: 'Unusual value'
                    })
                );
            });

            it('TC-21: Process completes cleanly when no anomalies detected', async () => {
                const mockData = [{ ...mockWasteSubmission }];
                const mockQuery = createAddDataMock(mockData, null);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                vi.mocked(AIService.analyzeData).mockResolvedValue([
                    { id: 'waste-uuid-1', is_anomaly: false, anomalies: [] }
                ] as any);

                const result = await dataManagementService.addData(mockWasteSubmission);

                expect(result).toEqual(mockData);
                expect(submissionAnomalyService.insert).not.toHaveBeenCalled();
            });
        });

        describe('Insert Errors', () => {
            it('TC-18: Throws ApplicationError on insert failure', async () => {
                const mockError = { code: '23505', message: 'Duplicate key violation' };
                const mockQuery = createAddDataMock([], mockError);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                await expect(dataManagementService.addData(mockWasteSubmission)).rejects.toThrow();
            });
        });

        describe('Additional Coverage', () => {
            it('TC-66: Custom performedBy value used correctly', async () => {
                const mockData = [{ ...mockWasteSubmission, submitted_by: 'user@example.com' }];
                const mockQuery = createAddDataMock(mockData, null);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                await dataManagementService.addData(mockWasteSubmission, 'user@example.com');

                expect(mockQuery.insert).toHaveBeenCalledWith(
                    expect.arrayContaining([
                        expect.objectContaining({ submitted_by: 'user@example.com' })
                    ])
                );
                expect(AuditService.logAction).toHaveBeenCalledWith(
                    expect.objectContaining({ performed_by: 'user@example.com' })
                );
            });

            it('TC-67: Batch with mixed anomaly results (some anomalous, some clean)', async () => {
                const mockData = [
                    { ...mockWasteSubmission, id: 'waste-uuid-1' },
                    { ...mockWasteSubmission, id: 'waste-uuid-2' },
                ];
                const mockQuery = createAddDataMock(mockData, null);
                supabaseAdminMock.from.mockReturnValue(mockQuery as any);

                vi.mocked(AIService.analyzeData).mockResolvedValue([
                    { id: 'waste-uuid-1', is_anomaly: true, anomalies: [{ column: 'food_waste', reason: 'Unusual' }] },
                    { id: 'waste-uuid-2', is_anomaly: false, anomalies: [] },
                ] as any);

                const result = await dataManagementService.addData(mockData);

                expect(result).toEqual(mockData);
                expect(submissionAnomalyService.insert).toHaveBeenCalledTimes(1);
                expect(submissionAnomalyService.insert).toHaveBeenCalledWith(
                    expect.objectContaining({ submission_id: 'waste-uuid-1' })
                );
            });
        });
    });

    // ============================================================
    // updateData (TC-22 to TC-29, TC-68)
    // ============================================================
    describe('updateData', () => {
        const mockOldData = { ...mockWasteSubmission, food_waste: '10', green_waste: '8' };
        const mockUpdatedData = [{ ...mockWasteSubmission, food_waste: '20' }];

        const setupUpdateMocks = (overrides: { fetchError?: any; updateError?: any; lookupError?: any } = {}) => {
            const fetchTerminal = {
                data: overrides.fetchError ? null : mockOldData,
                error: overrides.fetchError || null,
            };
            const fetchQuery = createChainableMock(fetchTerminal);

            const updateTerminal = {
                data: overrides.updateError ? null : mockUpdatedData,
                error: overrides.updateError || null,
            };
            const updateQuery = createChainableMock(updateTerminal);

            const lookupTerminal = {
                data: overrides.lookupError ? null : mockColumnLabel,
                error: overrides.lookupError || null,
            };
            const lookupQuery = createChainableMock(lookupTerminal);

            return { fetchQuery, updateQuery, lookupQuery };
        };

        it('TC-24: Old record fetched for comparison', async () => {
            const { fetchQuery } = setupUpdateMocks();
            supabaseAdminMock.from.mockReturnValue(fetchQuery as any);

            await dataManagementService.updateData('waste-uuid-1', { food_waste: '20' });

            expect(fetchQuery.single).toHaveBeenCalled();
        });

        it('TC-22: Single field updated successfully', async () => {
            const { fetchQuery, updateQuery, lookupQuery } = setupUpdateMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(updateQuery as any)
                .mockReturnValueOnce(lookupQuery as any);

            const result = await dataManagementService.updateData('waste-uuid-1', { food_waste: '20' });

            expect(updateQuery.update).toHaveBeenCalledWith(expect.objectContaining({ food_waste: '20' }));
            expect(result).toEqual(mockUpdatedData[0]);
        });

        it('TC-23: Audit log records changed fields only', async () => {
            const { fetchQuery, updateQuery, lookupQuery } = setupUpdateMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(updateQuery as any)
                .mockReturnValueOnce(lookupQuery as any);

            await dataManagementService.updateData('waste-uuid-1', { food_waste: '20', green_waste: '8' });

            expect(AuditService.logAction).toHaveBeenCalledWith(
                expect.objectContaining({
                    action_type: 'UPDATE',
                    record_id: 'waste-uuid-1',
                    old_data: expect.objectContaining({ 'Food Waste': '10' }),
                    new_data: expect.objectContaining({ 'Food Waste': '20' }),
                })
            );
            const auditCall = vi.mocked(AuditService.logAction).mock.calls[0][0];
            expect(auditCall.old_data).not.toHaveProperty('Green Waste');
        });

        it('TC-25: Column label retrieved successfully', async () => {
            const { fetchQuery, updateQuery, lookupQuery } = setupUpdateMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(updateQuery as any)
                .mockReturnValueOnce(lookupQuery as any);

            await dataManagementService.updateData('waste-uuid-1', { food_waste: '20' });

            expect(lookupQuery.eq).toHaveBeenCalledWith('column_name', 'food_waste');
        });

        it('TC-26: Update skipped entirely when no changes & audit log bypassed', async () => {
            const { fetchQuery, updateQuery } = setupUpdateMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(updateQuery as any);

            await dataManagementService.updateData('waste-uuid-1', { food_waste: '10' });

            expect(updateQuery.update).not.toHaveBeenCalled();
            expect(AuditService.logAction).not.toHaveBeenCalled();
        });

        it('TC-27: updated_at excluded from audit comparison', async () => {
            const { fetchQuery, updateQuery, lookupQuery } = setupUpdateMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(updateQuery as any)
                .mockReturnValueOnce(lookupQuery as any);

            await dataManagementService.updateData('waste-uuid-1', { food_waste: '20' });

            const auditCall = vi.mocked(AuditService.logAction).mock.calls[0][0];
            expect(auditCall.old_data).not.toHaveProperty('updated_at');
            expect(auditCall.new_data).not.toHaveProperty('updated_at');
        });

        it('TC-28: Throws update error when old record fetch fails', async () => {
            const { fetchQuery } = setupUpdateMocks({ fetchError: { code: 'PGRST116', message: 'Not found' } });
            supabaseAdminMock.from.mockReturnValue(fetchQuery as any);

            await expect(
                dataManagementService.updateData('non-existent-id', { food_waste: '20' })
            ).rejects.toEqual(expect.objectContaining({ code: 'PGRST116' }));
        });

        it('TC-29: Throws lookup error when waste_columns lookup fails', async () => {
            const { fetchQuery, updateQuery, lookupQuery } = setupUpdateMocks({
                lookupError: { code: 'PGRST116', message: 'Column not found' }
            });
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(updateQuery as any)
                .mockReturnValueOnce(lookupQuery as any);

            await expect(
                dataManagementService.updateData('waste-uuid-1', { food_waste: '20' })
            ).rejects.toEqual(expect.objectContaining({ code: 'PGRST116' }));
        });

        it('TC-68: Multi-field update with partial label lookup', async () => {
            const multiFieldData = { food_waste: '20', green_waste: '15' };
            const { fetchQuery, updateQuery } = setupUpdateMocks();

            // Two different lookup responses for two different columns
            const foodWasteLookup = createChainableMock({ data: { label: 'Food Waste' }, error: null });
            const greenWasteLookup = createChainableMock({ data: { label: 'Green Waste' }, error: null });

            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(updateQuery as any)
                .mockReturnValueOnce(foodWasteLookup as any)
                .mockReturnValueOnce(greenWasteLookup as any);

            await dataManagementService.updateData('waste-uuid-1', multiFieldData);

            expect(AuditService.logAction).toHaveBeenCalledWith(
                expect.objectContaining({
                    action_type: 'UPDATE',
                    old_data: expect.objectContaining({
                        'Food Waste': '10',
                        'Green Waste': '8',
                    }),
                })
            );
        });
    });

    // ============================================================
    // addColumn (TC-30 to TC-36)
    // ============================================================
    describe('addColumn', () => {
        describe('Name Normalization', () => {
            it('TC-30: camelCase label converted to snake_case', async () => {
                supabaseAdminMock.rpc.mockResolvedValue({ data: null, error: null } as any);

                await dataManagementService.addColumn('camelCase', 'text', '', 'user-uuid');

                expect(supabaseAdminMock.rpc).toHaveBeenCalledWith(
                    'add_waste_data_column',
                    expect.objectContaining({ col_name: 'camel_case' })
                );
            });

            it('TC-31: Spaces and special chars cleaned', async () => {
                supabaseAdminMock.rpc.mockResolvedValue({ data: null, error: null } as any);

                await dataManagementService.addColumn('Dry-Waste Landscape!', 'numeric', '0', 'user-uuid');

                expect(supabaseAdminMock.rpc).toHaveBeenCalledWith(
                    'add_waste_data_column',
                    expect.objectContaining({ col_name: 'dry_waste_landscape' })
                );
            });
        });

        describe('RPC Success', () => {
            it('TC-32: RPC parameters passed correctly', async () => {
                supabaseAdminMock.rpc.mockResolvedValue({ data: null, error: null } as any);

                await dataManagementService.addColumn('Food Waste', 'numeric', '0', 'user-uuid');

                expect(supabaseAdminMock.rpc).toHaveBeenCalledWith('add_waste_data_column', {
                    col_name: 'food_waste',
                    col_type: 'numeric',
                    default_val: '0',
                    col_label: 'Food Waste',
                });
            });

            it('TC-33: Audit log recorded with ADD COLUMN action', async () => {
                supabaseAdminMock.rpc.mockResolvedValue({ data: null, error: null } as any);

                await dataManagementService.addColumn('Food Waste', 'numeric', '0', 'user-uuid');

                expect(AuditService.logAction).toHaveBeenCalledWith(
                    expect.objectContaining({
                        action_type: 'ADD COLUMN',
                        new_data: expect.objectContaining({ column_name: 'food_waste', column_type: 'numeric' }),
                    })
                );
            });
        });

        describe('RPC Failure', () => {
            it('TC-34: Duplicate + inactive column throws ApplicationError', async () => {
                const duplicateError = { code: '23505', message: 'duplicate key value' };
                supabaseAdminMock.rpc.mockResolvedValue({ data: null, error: duplicateError } as any);

                const lookupQuery = createChainableMock({ data: { is_active: false }, error: null });
                supabaseAdminMock.from.mockReturnValue(lookupQuery as any);

                await expect(
                    dataManagementService.addColumn('food_waste', 'numeric', '0', 'user-uuid')
                ).rejects.toThrow('Column with the same name is recoverable');
            });

            it('TC-35: Duplicate + active column re-throws original Postgres error', async () => {
                const duplicateError = { code: '23505', message: 'duplicate key value' };
                supabaseAdminMock.rpc.mockResolvedValue({ data: null, error: duplicateError } as any);

                const lookupQuery = createChainableMock({ data: { is_active: true }, error: null });
                supabaseAdminMock.from.mockReturnValue(lookupQuery as any);

                await expect(
                    dataManagementService.addColumn('food_waste', 'numeric', '0', 'user-uuid')
                ).rejects.toThrow('duplicate key value');
            });

            it('TC-36: Non-23505 error thrown as-is', async () => {
                const otherError = { code: 'PGRST200', message: 'RPC function not found' };
                supabaseAdminMock.rpc.mockResolvedValue({ data: null, error: otherError } as any);

                await expect(
                    dataManagementService.addColumn('New Column', 'text', '', 'user-uuid')
                ).rejects.toEqual(otherError);
            });
        });
    });

    // ============================================================
    // dropAllowedColumn (TC-37 to TC-40, TC-69)
    // ============================================================
    describe('dropAllowedColumn', () => {
        const setupDropMock = (overrides: { error?: any; label?: string } = {}) => {
            const terminal = {
                data: overrides.error ? null : { label: overrides.label || 'Food Waste' },
                error: overrides.error || null,
            };
            return createChainableMock(terminal);
        };

        it('TC-37: Column deactivated successfully', async () => {
            const mockQuery = setupDropMock({ label: 'Food Waste' });
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            await dataManagementService.dropAllowedColumn('food_waste', 'user-uuid');

            expect(mockQuery.update).toHaveBeenCalledWith(
                expect.objectContaining({ is_active: false, deactivated_at: expect.any(Date) })
            );
        });

        it('TC-38: Sets is_active=false and populates deactivated_at', async () => {
            const mockQuery = setupDropMock({ label: 'Food Waste' });
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            await dataManagementService.dropAllowedColumn('food_waste', 'user-uuid');

            const updateArg = vi.mocked(mockQuery.update).mock.calls[0][0];
            expect(updateArg.is_active).toBe(false);
            expect(updateArg.deactivated_at).toBeInstanceOf(Date);
        });

        it('TC-39: Audit log recorded with DROP COLUMN action', async () => {
            const mockQuery = setupDropMock({ label: 'Food Waste' });
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            await dataManagementService.dropAllowedColumn('food_waste', 'user-uuid');

            expect(AuditService.logAction).toHaveBeenCalledWith(
                expect.objectContaining({
                    action_type: 'DROP COLUMN',
                    record_id: 'Food Waste',
                })
            );
        });

        it('TC-40: Throws database exception on Supabase failure', async () => {
            const mockError = { code: 'PGRST100', message: 'Update failed' };
            const mockQuery = setupDropMock({ error: mockError });
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            await expect(
                dataManagementService.dropAllowedColumn('food_waste', 'user-uuid')
            ).rejects.toEqual(mockError);
        });

        it('TC-69: Throws appropriate error when column not found', async () => {
            const notFoundError = { code: 'PGRST116', message: 'No rows found' };
            const mockQuery = setupDropMock({ error: notFoundError });
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            await expect(
                dataManagementService.dropAllowedColumn('non_existent_column', 'user-uuid')
            ).rejects.toEqual(notFoundError);
        });
    });

    // ============================================================
    // deleteData (TC-41 to TC-46)
    // ============================================================
    describe('deleteData', () => {
        const setupDeleteDataMocks = (overrides: {
            fetchError?: any;
            itemToDelete?: any;
            recoveryError?: any;
            deleteError?: any;
        } = {}) => {
            const item = overrides.itemToDelete !== undefined ? overrides.itemToDelete : mockWasteSubmission;
            const fetchTerminal = { data: item, error: overrides.fetchError || null };
            const fetchQuery = createChainableMock(fetchTerminal);

            const recoveryQuery = createChainableMock({ data: null, error: overrides.recoveryError || null });

            const deleteTerminal = { data: null, error: overrides.deleteError || null };
            const deleteQuery = createChainableMock(deleteTerminal);

            return { fetchQuery, recoveryQuery, deleteQuery };
        };

        it('TC-41: Deleted successfully', async () => {
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteDataMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            const result = await dataManagementService.deleteData('waste-uuid-1');

            expect(result).toBe(true);
        });

        it('TC-42: Item stored in recovery table with delete_log_id matching audit log id', async () => {
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteDataMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            await dataManagementService.deleteData('waste-uuid-1');

            const insertArg = vi.mocked(recoveryQuery.insert).mock.calls[0][0];
            expect(insertArg[0].delete_log_id).toBe('fixed-delete-log-uuid');

            const auditCall = vi.mocked(AuditService.logAction).mock.calls[0][0];
            expect(auditCall.id).toBe('fixed-delete-log-uuid');
        });

        it('TC-43: Action log recorded with DELETE action (fires last)', async () => {
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteDataMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            await dataManagementService.deleteData('waste-uuid-1');

            expect(AuditService.logAction).toHaveBeenCalledWith(
                expect.objectContaining({
                    id: 'fixed-delete-log-uuid',
                    action_type: 'DELETE',
                    record_id: 'waste-uuid-1',
                })
            );
        });

        it('TC-44: Throws "Item not found" when record does not exist', async () => {
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteDataMocks({ itemToDelete: null });
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            await expect(dataManagementService.deleteData('non-existent-id')).rejects.toThrow('Item not found');
        });

        it('TC-45: Throws recovery insert error', async () => {
            const recoveryError = { code: '23503', message: 'Foreign key violation' };
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteDataMocks({ recoveryError });
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            await expect(dataManagementService.deleteData('waste-uuid-1')).rejects.toEqual(recoveryError);
            // Main delete should NOT have been called
            expect(deleteQuery.delete).not.toHaveBeenCalled();
        });

        it('TC-46: Throws deletion error when main table delete fails', async () => {
            const deleteError = { code: 'PGRST100', message: 'Delete failed' };
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteDataMocks({ deleteError });
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            await expect(dataManagementService.deleteData('waste-uuid-1')).rejects.toEqual(deleteError);
        });
    });

    // ============================================================
    // deleteMultipleData (TC-47 to TC-53, TC-70)
    // ============================================================
    describe('deleteMultipleData', () => {
        const setupDeleteMultipleMocks = (overrides: {
            fetchError?: any;
            itemsToDelete?: any[];
            recoveryError?: any;
            deleteError?: any;
        } = {}) => {
            const items = overrides.itemsToDelete || [mockWasteSubmission, { ...mockWasteSubmission, id: 'waste-uuid-2' }];
            const fetchTerminal = {
                data: overrides.fetchError ? null : items,
                error: overrides.fetchError || null,
            };
            const fetchQuery = createChainableMock(fetchTerminal);

            const recoveryQuery = createChainableMock({ data: null, error: overrides.recoveryError || null });

            const deleteTerminal = { data: null, error: overrides.deleteError || null };
            const deleteQuery = createChainableMock(deleteTerminal);

            return { fetchQuery, recoveryQuery, deleteQuery };
        };

        it('TC-47: Batch deleted successfully', async () => {
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteMultipleMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            const result = await dataManagementService.deleteMultipleData(['waste-uuid-1', 'waste-uuid-2']);

            expect(result).toBe(true);
        });

        it('TC-48: All items stored in recovery table with delete_log_id matching audit log id', async () => {
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteMultipleMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            await dataManagementService.deleteMultipleData(['waste-uuid-1', 'waste-uuid-2']);

            const insertArg = vi.mocked(recoveryQuery.insert).mock.calls[0][0];
            expect(insertArg).toHaveLength(2);
            expect(insertArg[0].delete_log_id).toBe('fixed-delete-log-uuid');
            expect(insertArg[1].delete_log_id).toBe('fixed-delete-log-uuid');

            const auditCall = vi.mocked(AuditService.logAction).mock.calls[0][0];
            expect(auditCall.id).toBe('fixed-delete-log-uuid');
        });

        it('TC-49: Action log recorded with DELETE action (fires last)', async () => {
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteMultipleMocks();
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            await dataManagementService.deleteMultipleData(['waste-uuid-1', 'waste-uuid-2']);

            expect(AuditService.logAction).toHaveBeenCalledWith(
                expect.objectContaining({
                    id: 'fixed-delete-log-uuid',
                    action_type: 'DELETE',
                    record_id: ['waste-uuid-1', 'waste-uuid-2'],
                })
            );
        });

        it('TC-50: Throws fetch error', async () => {
            const fetchError = { code: 'PGRST100', message: 'Fetch failed' };
            const { fetchQuery } = setupDeleteMultipleMocks({ fetchError });
            supabaseAdminMock.from.mockReturnValue(fetchQuery as any);

            await expect(
                dataManagementService.deleteMultipleData(['waste-uuid-1'])
            ).rejects.toEqual(fetchError);
        });

        it('TC-51: Throws batch recovery error', async () => {
            const recoveryError = { code: '23503', message: 'FK violation' };
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteMultipleMocks({ recoveryError });
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            await expect(
                dataManagementService.deleteMultipleData(['waste-uuid-1', 'waste-uuid-2'])
            ).rejects.toEqual(recoveryError);
        });

        it('TC-52: Throws batch delete error', async () => {
            const deleteError = { code: 'PGRST100', message: 'Delete failed' };
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteMultipleMocks({ deleteError });
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            await expect(
                dataManagementService.deleteMultipleData(['waste-uuid-1', 'waste-uuid-2'])
            ).rejects.toEqual(deleteError);
        });

        it('TC-53: Empty ids array skips recovery, action log fires, returns true', async () => {
            const result = await dataManagementService.deleteMultipleData([]);

            expect(result).toBe(true);
            expect(supabaseAdminMock.from).not.toHaveBeenCalled();
            expect(AuditService.logAction).toHaveBeenCalledWith(
                expect.objectContaining({ action_type: 'DELETE', record_id: [] })
            );
        });

        it('TC-70: Partial deletion with non-existent IDs', async () => {
            const existingItems = [mockWasteSubmission];
            const { fetchQuery, recoveryQuery, deleteQuery } = setupDeleteMultipleMocks({
                itemsToDelete: existingItems,
            });
            supabaseAdminMock.from
                .mockReturnValueOnce(fetchQuery as any)
                .mockReturnValueOnce(recoveryQuery as any)
                .mockReturnValueOnce(deleteQuery as any);

            const result = await dataManagementService.deleteMultipleData([
                'waste-uuid-1',
                'non-existent-id',
            ]);

            expect(result).toBe(true);
            const insertArg = vi.mocked(recoveryQuery.insert).mock.calls[0][0];
            expect(insertArg).toHaveLength(1);
        });
    });

    // ============================================================
    // getSummaryByYear (TC-57 to TC-62, TC-71) - Snapshot Testing
    // ============================================================
    describe('getSummaryByYear', () => {
        const mockYearData = [
            { ...mockWasteSubmission, date: '2025-01-15', status: 'Approved' },
            { ...mockWasteSubmission, id: 'waste-uuid-2', date: '2025-01-20', status: 'Approved' },
            { ...mockWasteSubmission, id: 'waste-uuid-3', date: '2025-02-10', status: 'Approved' },
        ];

        const setupSummaryMock = (overrides: { data?: any[]; error?: any } = {}) => {
            const terminalValue = {
                data: overrides.data !== undefined ? overrides.data : mockYearData,
                error: overrides.error || null,
            };
            return createChainableMock(terminalValue);
        };

        it('TC-57: Aggregates full year metrics', async () => {
            const mockQuery = setupSummaryMock();
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            const result = await dataManagementService.getSummaryByYear('2025');

            expect(result).toHaveLength(12);
            expect(mockQuery.gte).toHaveBeenCalledWith('date', '2025-01-01');
            expect(mockQuery.lte).toHaveBeenCalledWith('date', '2025-12-31');
        });

        it('TC-58: Returns all 12 months pre-initialized', async () => {
            const mockQuery = setupSummaryMock({ data: [] });
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            const result = await dataManagementService.getSummaryByYear('2025');

            expect(result).toHaveLength(12);
            const monthNames = [
                "January", "February", "March", "April", "May", "June",
                "July", "August", "September", "October", "November", "December"
            ];
            result.forEach((month: any, index: number) => {
                expect(month.month).toBe(monthNames[index]);
                expect(month.monthIndex).toBe(index);
            });
        });

        it('TC-59: Correctly sums all metrics per month (snapshot)', async () => {
            const mockQuery = setupSummaryMock();
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            const result = await dataManagementService.getSummaryByYear('2025');

            expect(result).toMatchSnapshot();
        });

        it('TC-60: Handles null/NaN numeric fields safely', async () => {
            const nullData = [
                { ...mockWasteSubmission, date: '2025-01-15', food_waste_compost_open_air: null, food_waste_anaerobic_digestion: 'invalid' },
            ];
            const mockQuery = setupSummaryMock({ data: nullData });
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            // Should not throw — null/NaN values default to 0
            const result = await dataManagementService.getSummaryByYear('2025');

            expect(result).toHaveLength(12);
            // foodWaste = parseFloat(null) || 0 + parseFloat('invalid') || 0 = 0 + 0 = 0
            // But other fields from mockWasteSubmission still sum
            expect(result[0].foodWaste).toBe(0);
        });

        it('TC-61: Unmapped months remain zeroed out', async () => {
            const mockQuery = setupSummaryMock({ data: [] });
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            const result = await dataManagementService.getSummaryByYear('2025');

            result.slice(2).forEach((month: any) => {
                expect(month.foodWaste).toBe(0);
                expect(month.greenWaste).toBe(0);
            });
        });

        it('TC-62: Throws database exception on Supabase error', async () => {
            const mockError = { code: 'PGRST100', message: 'Query timeout' };
            const mockQuery = setupSummaryMock({ error: mockError });
            mockQuery.lte.mockReturnValue({
                then: (resolve: any, reject: any) => reject(mockError),
            });
            mockQuery.then = (resolve: any, reject: any) => reject(mockError);
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            await expect(dataManagementService.getSummaryByYear('2025')).rejects.toEqual(mockError);
        });

        it('TC-71: All months remain zeroed for empty year', async () => {
            const mockQuery = setupSummaryMock({ data: [] });
            supabaseAdminMock.from.mockReturnValue(mockQuery as any);

            const result = await dataManagementService.getSummaryByYear('2025');

            // All 12 months should be present with zeroed values
            expect(result).toHaveLength(12);
            result.forEach((month: any) => {
                expect(month.foodWaste).toBe(0);
                expect(month.greenWaste).toBe(0);
                expect(month.textileWaste).toBe(0);
                expect(month.recyclables).toBe(0);
                expect(month.wetWaste).toBe(0);
                expect(month.dryWaste).toBe(0);
                expect(month.wasteComposted).toBe(0);
                expect(month.wasteToLandfill).toBe(0);
            });
        });
    });
});

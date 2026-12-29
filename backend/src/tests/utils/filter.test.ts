import { describe, it, expect, beforeEach } from 'vitest';
import {createChainableMock} from "../services/helpers/supabaseMock.js";
import {applyFilters} from "../../utils/filter.js";

describe('applyFilters', () => {
    let mockQuery: any;

    beforeEach(() => {
        mockQuery = createChainableMock({ data: [], error: null });
    });

    // =========================================================================
    // 1. Core Filter Execution & Default Fallbacks
    // =========================================================================
    describe('1. Core Filter Execution & Default Fallbacks', () => {
        it('TC-01: should apply partial text search (ilike) with wildcards as default fallback', () => {
            applyFilters(mockQuery, [{ field: 'name', value: 'john' }]);
            expect(mockQuery.ilike).toHaveBeenCalledWith('name', '%john%');
        });

        it('TC-02: should coerce string boolean "true" and "false" to boolean primitives using .eq()', () => {
            applyFilters(mockQuery, [
                { field: 'is_active', value: 'true' },
                { field: 'is_archived', value: 'false' },
            ]);
            expect(mockQuery.eq).toHaveBeenCalledWith('is_active', true);
            expect(mockQuery.eq).toHaveBeenCalledWith('is_archived', false);
        });

        it('TC-03: should apply exact comparison for non-string boolean values', () => {
            applyFilters(mockQuery, [{ field: 'is_verified', value: true, operator: '=' }]);
            expect(mockQuery.eq).toHaveBeenCalledWith('is_verified', true);
        });
    });

    // =========================================================================
    // 2. Exact Field Matching Rules
    // =========================================================================
    describe('2. Exact Field Matching Rules', () => {
        it('TC-04: should perform exact match (.eq) for default exact fields like "id"', () => {
            applyFilters(mockQuery, [{ field: 'id', value: '123-abc' }]);
            expect(mockQuery.eq).toHaveBeenCalledWith('id', '123-abc');
        });

        it('TC-05: should perform exact match (.eq) for custom configured exactFields', () => {
            applyFilters(
                mockQuery,
                [{ field: 'status', value: 'Approved' }],
                { exactFields: ['status'] }
            );
            expect(mockQuery.eq).toHaveBeenCalledWith('status', 'Approved');
        });
    });

    // =========================================================================
    // 3. Column Remapping
    // =========================================================================
    describe('3. Column Remapping', () => {
        it('TC-06: should target remapped column name when columnMap is provided', () => {
            applyFilters(
                mockQuery,
                [{ field: 'date', value: '2026-01-01', operator: '>' }],
                { columnMap: { date: 'created_at' } }
            );
            expect(mockQuery.gt).toHaveBeenCalledWith('created_at', '2026-01-01T23:59:59');
        });
    });

    // =========================================================================
    // 4. Date & Timestamp Formatting Rules
    // =========================================================================
    describe('4. Date & Timestamp Formatting Rules', () => {
        it('keeps both bounds of an inclusive reporting date range', () => {
            applyFilters(mockQuery, [
                { field: 'date', operator: '>=', value: '2025-01-01' },
                { field: 'date', operator: '<=', value: '2025-12-31' },
            ]);
            expect(mockQuery.gte).toHaveBeenCalledExactlyOnceWith('date', '2025-01-01');
            expect(mockQuery.lte).toHaveBeenCalledExactlyOnceWith('date', '2025-12-31');
        });
        it('TC-07: should expand date with ">" operator to end-of-day timestamp T23:59:59', () => {
            applyFilters(mockQuery, [{ field: 'date', value: '2026-05-10', operator: '>' }]);
            expect(mockQuery.gt).toHaveBeenCalledWith('date', '2026-05-10T23:59:59');
        });

        it('TC-08: should expand date with "<" operator to start-of-day timestamp T00:00:00', () => {
            applyFilters(mockQuery, [{ field: 'updated_at', value: '2026-05-10', operator: '<' }]);
            expect(mockQuery.lt).toHaveBeenCalledWith('updated_at', '2026-05-10T00:00:00');
        });

        it('TC-09: should perform full-day range filter (.gte and .lte) when date operator is "=" or missing', () => {
            applyFilters(mockQuery, [{ field: 'date', value: '2026-05-10' }]);
            expect(mockQuery.gte).toHaveBeenCalledWith('date', '2026-05-10T00:00:00');
            expect(mockQuery.lte).toHaveBeenCalledWith('date', '2026-05-10T23:59:59');
        });
    });

    // =========================================================================
    // 5. Standard Comparison Operators
    // =========================================================================
    describe('5. Standard Comparison Operators', () => {
        it('TC-10: should execute .gt() when operator is ">"', () => {
            applyFilters(mockQuery, [{ field: 'amount', value: 100, operator: '>' }]);
            expect(mockQuery.gt).toHaveBeenCalledWith('amount', 100);
        });

        it('TC-11: should execute .lt() when operator is "<"', () => {
            applyFilters(mockQuery, [{ field: 'amount', value: 50, operator: '<' }]);
            expect(mockQuery.lt).toHaveBeenCalledWith('amount', 50);
        });

        it('TC-12: should execute .gte() when operator is ">="', () => {
            applyFilters(mockQuery, [{ field: 'amount', value: 100, operator: '>=' }]);
            expect(mockQuery.gte).toHaveBeenCalledWith('amount', 100);
        });

        it('TC-13: should execute .lte() when operator is "<="', () => {
            applyFilters(mockQuery, [{ field: 'amount', value: 50, operator: '<=' }]);
            expect(mockQuery.lte).toHaveBeenCalledWith('amount', 50);
        });

        it('TC-14: should execute .eq() when operator is "="', () => {
            applyFilters(mockQuery, [{ field: 'category', value: 'Organic', operator: '=' }]);
            expect(mockQuery.eq).toHaveBeenCalledWith('category', 'Organic');
        });
    });

    // =========================================================================
    // 6. Input Guarding & Edge Cases
    // =========================================================================
    describe('6. Input Guarding & Edge Cases', () => {
        it('TC-15: should ignore filters with missing fields, undefined, null, or empty string values', () => {
            applyFilters(mockQuery, [
                { field: '', value: 'test' },
                { field: 'name', value: undefined },
                { field: 'email', value: null },
                { field: 'title', value: '' },
            ]);
            expect(mockQuery.ilike).not.toHaveBeenCalled();
            expect(mockQuery.eq).not.toHaveBeenCalled();
        });

        it('TC-16: should return query unmodified when filter array is empty or undefined', () => {
            applyFilters(mockQuery, []);
            applyFilters(mockQuery, undefined);
            expect(mockQuery.ilike).not.toHaveBeenCalled();
            expect(mockQuery.eq).not.toHaveBeenCalled();
        });

        it('TC-17: should return the chainable query builder instance', () => {
            const result = applyFilters(mockQuery, [{ field: 'name', value: 'test' }]);
            expect(result).toBe(mockQuery);
        });
    });
});

import { describe, it, expect, beforeEach } from 'vitest';
import {createChainableMock} from "../services/helpers/supabaseMock.js";
import {applyPagination} from "../../utils/pagination.js";

describe('applyPagination', () => {
    let mockQuery: any;

    beforeEach(() => {
        mockQuery = createChainableMock({ data: [], error: null });
    });

    // =========================================================================
    // 1. Normal Operational Scenarios
    // =========================================================================
    describe('1. Normal Operational Scenarios', () => {
        it('TC-01: should request exact range [0, 9] for page=1 and pageSize=10', () => {
            applyPagination(mockQuery, 1, 10);
            expect(mockQuery.range).toHaveBeenCalledWith(0, 9);
        });

        it('TC-02: should request exact range [40, 59] for arbitrary middle page=3 and pageSize=20', () => {
            applyPagination(mockQuery, 3, 20);
            expect(mockQuery.range).toHaveBeenCalledWith(40, 59);
        });

        it('TC-03: should request exact range [4, 4] for single item pagination page=5 and pageSize=1', () => {
            applyPagination(mockQuery, 5, 1);
            expect(mockQuery.range).toHaveBeenCalledWith(4, 4);
        });

        it('TC-04: should parse string integers ("2", "15") and request range [15, 29]', () => {
            applyPagination(mockQuery, '2' as any, '15' as any);
            expect(mockQuery.range).toHaveBeenCalledWith(15, 29);
        });
    });

    // =========================================================================
    // 2. Missing & Optional Parameter Scenarios
    // =========================================================================
    describe('2. Missing & Optional Parameter Scenarios', () => {
        it('TC-05: should return query unpaginated when both parameters are omitted', () => {
            applyPagination(mockQuery, undefined, undefined);
            expect(mockQuery.range).not.toHaveBeenCalled();
        });

        it('TC-06: should return query unpaginated when page is provided but pageSize is omitted', () => {
            applyPagination(mockQuery, 1, undefined);
            expect(mockQuery.range).not.toHaveBeenCalled();
        });

        it('TC-07: should return query unpaginated when pageSize is provided but page is omitted', () => {
            applyPagination(mockQuery, undefined, 10);
            expect(mockQuery.range).not.toHaveBeenCalled();
        });
    });

    // =========================================================================
    // 3. Boundary & Out-of-Bounds Input Scenarios
    // =========================================================================
    describe('3. Boundary & Out-of-Bounds Input Scenarios', () => {
        it('TC-08: should normalize zero page (page=0) to page 1 and request range [0, 9]', () => {
            applyPagination(mockQuery, 0, 10);
            expect(mockQuery.range).toHaveBeenCalledWith(0, 9);
        });

        it('TC-09: should normalize negative page (page=-3) to page 1 and request range [0, 9]', () => {
            applyPagination(mockQuery, -3, 10);
            expect(mockQuery.range).toHaveBeenCalledWith(0, 9);
        });

        it('TC-10: should normalize zero page size (pageSize=0) to minimum size 1 and request range [0, 0]', () => {
            applyPagination(mockQuery, 1, 0);
            expect(mockQuery.range).toHaveBeenCalledWith(0, 0);
        });

        it('TC-11: should normalize negative page size (pageSize=-5) to minimum size 1 and request range [0, 0]', () => {
            applyPagination(mockQuery, 1, -5);
            expect(mockQuery.range).toHaveBeenCalledWith(0, 0);
        });
    });

    // =========================================================================
    // 4. Security & Resource Protection Scenarios
    // =========================================================================
    describe('4. Security & Resource Protection Scenarios', () => {
        it('TC-12: should clamp page size exceeding standard max cap (pageSize=5000) to 100 [0, 99]', () => {
            applyPagination(mockQuery, 1, 5000);
            expect(mockQuery.range).toHaveBeenCalledWith(0, 99);
        });

        it('TC-13: should clamp page size exceeding custom max cap (pageSize=50, maxPageSize=25) to [0, 24]', () => {
            applyPagination(mockQuery, 1, 50, 25);
            expect(mockQuery.range).toHaveBeenCalledWith(0, 24);
        });

        it('TC-14: should accept size matching exact max cap (pageSize=100, maxPageSize=100) as range [0, 99]', () => {
            applyPagination(mockQuery, 1, 100, 100);
            expect(mockQuery.range).toHaveBeenCalledWith(0, 99);
        });
    });

    // =========================================================================
    // 5. Malformed & Edge Data Type Scenarios
    // =========================================================================
    describe('5. Malformed & Edge Data Type Scenarios', () => {
        it('TC-15: should bypass pagination gracefully when non-digit strings ("first", "all") are passed', () => {
            applyPagination(mockQuery, 'first' as any, 'all' as any);
            expect(mockQuery.range).not.toHaveBeenCalled();
        });

        it('TC-16: should truncate or handle fractional/decimal inputs safely', () => {
            applyPagination(mockQuery, 1.5, 10.8);
            expect(mockQuery.range).toHaveBeenCalled();
            const [from, to] = mockQuery.range.mock.calls[0];
            expect(Number.isInteger(from)).toBe(true);
            expect(Number.isInteger(to)).toBe(true);
        });

        it('TC-17: should gracefully bypass range execution on special numeric types like NaN or Infinity', () => {
            applyPagination(mockQuery, NaN, 10);
            applyPagination(mockQuery, 1, Infinity);
            expect(mockQuery.range).not.toHaveBeenCalled();
        });
    });

    // =========================================================================
    // 6. Return Contract Verification
    // =========================================================================
    describe('6. Return Contract Verification', () => {
        it('TC-18: should return the chainable query builder object for downstream execution', () => {
            const result = applyPagination(mockQuery, 1, 10);
            expect(result).toBe(mockQuery);
        });
    });
});
import { describe, it, expect, vi, beforeEach } from 'vitest';
import dataManagementService from '../../services/dataManagementService.js';

// Mock dependencies to isolate the unit under test
vi.mock('../../config/supabase.js', () => ({
    supabaseAdmin: {
        from: vi.fn(),
    },
}));

vi.mock('../../services/auditService.js', () => ({
    default: {
        logAction: vi.fn(),
    },
}));

vi.mock('../../services/AIService.js', () => ({
    default: {
        analyzeData: vi.fn(),
    },
}));

vi.mock('../../services/submissionAnomalyService.js', () => ({
    default: {
        insert: vi.fn(),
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

describe('DataManagementService', () => {
    describe('getAllData', () => {
        it('should return approved waste submissions with total count', async () => {
            const mockData = [
                { id: 'uuid-1', status: 'Approved', date: '2025-01-15' },
                { id: 'uuid-2', status: 'Approved', date: '2025-02-20' },
            ];

            // Build a chainable mock that mimics the Supabase query builder
            const mockQuery = {
                select: vi.fn().mockReturnThis(),
                eq: vi.fn().mockReturnThis(),
                order: vi.fn().mockReturnThis(),
                range: vi.fn(),
            };

            mockQuery.select.mockReturnValue(mockQuery);
            mockQuery.eq.mockReturnValue(mockQuery);
            mockQuery.order.mockResolvedValue({ data: mockData, error: null, count: 2 });

            const supabaseAdmin = (await import('../../config/supabase.js')).supabaseAdmin;
            vi.mocked(supabaseAdmin.from).mockReturnValue(mockQuery as any);

            const result = await dataManagementService.getAllData();

            expect(result).toEqual({ data: mockData, total: 2 });
            expect(supabaseAdmin.from).toHaveBeenCalledWith('waste_submissions');
            expect(mockQuery.eq).toHaveBeenCalledWith('status', 'Approved');
        });
    });
});

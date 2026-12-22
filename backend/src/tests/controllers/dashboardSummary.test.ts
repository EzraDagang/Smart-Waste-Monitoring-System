import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { getSummary } from '../../controllers/dataManagementController.js';
import service from '../../services/dataManagementService.js';
import { dashboardCategoryKeys } from '../../types/dashboardSummary.js';
import type { DashboardSummary } from '../../types/dashboardSummary.js';

vi.mock('../../services/dataManagementService.js', () => ({ default: { getSummaryByYear: vi.fn() } }));

describe('dashboard summary query', () => {
    const json = vi.fn();
    const next = vi.fn();
    const run = (query: object) => getSummary({ query } as Request, { json } as unknown as Response, next as NextFunction);
    beforeEach(() => vi.resetAllMocks());

    it('passes a selected public subset and returns the typed summary unchanged', async () => {
        const result: DashboardSummary = {
            months: [], totals: { categories: { textileWaste: 5 }, grandTotal: 5 },
            categoryTotals: Object.fromEntries(dashboardCategoryKeys.map(key => [key, 0])) as DashboardSummary['categoryTotals'],
            breakdowns: {
                diversion: { monthlyTotals: [], grandTotal: 0 },
                recycled: { monthlyTotals: [], grandTotal: 0 },
                breakdown: { monthlyTotals: [], grandTotal: 0 },
            },
        };
        vi.mocked(service.getSummaryByYear).mockResolvedValue(result);
        await run({ year: '2025', categories: 'textileWaste,recyclables' });
        expect(service.getSummaryByYear).toHaveBeenCalledWith('2025', ['textileWaste', 'recyclables'], undefined);
        expect(json).toHaveBeenCalledWith(result);
    });

    it('distinguishes no categories from omitted categories', async () => {
        await run({ year: '2025', categories: '' });
        expect(service.getSummaryByYear).toHaveBeenLastCalledWith('2025', [], undefined);
        await run({ year: '2025' });
        expect(service.getSummaryByYear).toHaveBeenLastCalledWith('2025', undefined, undefined);
    });

    it('accepts all enabled public tab subsets in one request', async () => {
        const groups = { diversion: ['foodWaste'], recycled: [], breakdown: ['textileWaste'] };
        await run({ year: '2025', breakdowns: JSON.stringify(groups) });
        expect(service.getSummaryByYear).toHaveBeenCalledWith('2025', undefined, groups);
    });

    it('rejects invalid breakdown JSON', async () => {
        await run({ year: '2025', breakdowns: '{' });
        expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
        expect(service.getSummaryByYear).not.toHaveBeenCalled();
    });

    it.each([{ breakdowns: ['diversion'] }, { year: ['2025'] }, { categories: ['foodWaste'] }, { categories: { key: 'foodWaste' } }])('rejects structured query parameters %j', async query => {
        await run(query);
        expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
        expect(service.getSummaryByYear).not.toHaveBeenCalled();
    });
});

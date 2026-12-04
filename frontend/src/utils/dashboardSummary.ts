import type { DashboardCategoryKey, DashboardSummary, DashboardTab } from '../types/dashboardSummary';

/** Select precomputed totals; switching views performs no weight arithmetic or requests. */
export function selectDashboardSummary(summary: DashboardSummary | null, tab: DashboardTab, category: string) {
    const singleCategory = category === 'all' ? null : category as DashboardCategoryKey;
    return {
        months: summary?.months.map((month, index) => ({
            ...month,
            totalWeight: singleCategory ? month[singleCategory] : summary.breakdowns[tab].monthlyTotals[index]!,
        })) ?? [],
        categories: summary?.categoryTotals ?? {} as Partial<Record<DashboardCategoryKey, number>>,
        grandTotal: summary ? (singleCategory ? summary.categoryTotals[singleCategory] : summary.breakdowns[tab].grandTotal) : 0,
    };
}

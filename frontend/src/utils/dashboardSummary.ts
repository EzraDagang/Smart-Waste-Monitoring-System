import type { DashboardCategoryKey, DashboardSummary, DashboardTab } from '../types/dashboardSummary';

export const wasteDiversionCategories: { key: DashboardCategoryKey; label: string }[] = [
    { key: 'recyclables', label: 'Waste/Material Separated & Collected' },
    { key: 'textileWaste', label: 'Textile Waste Recycled/Reused' },
    { key: 'greenWaste', label: 'Green Waste Compost (Open Air Piles)' },
    { key: 'foodWasteAnaerobic', label: 'Food Waste Digested (Anaerobic Digestion)' },
    { key: 'foodWasteOpenAir', label: 'Food Waste Compost (Open Air Piles)' },
];

export function normalizePublicDashboardTabs(tabs: DashboardTab[]): DashboardTab[] {
    return tabs.filter(tab => tab === 'diversion');
}

export function normalizePublicDashboardCategories(categories: Partial<Record<DashboardTab, DashboardCategoryKey[]>>) {
    const diversion = (categories.diversion ?? []).flatMap((key): DashboardCategoryKey[] =>
        key === 'foodWaste' ? ['foodWasteAnaerobic', 'foodWasteOpenAir'] : [key]);
    return { ...categories, diversion: [...new Set(diversion)] };
}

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

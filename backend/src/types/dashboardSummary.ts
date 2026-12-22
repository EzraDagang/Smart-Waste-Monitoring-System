export const dashboardCategoryKeys = [
    'foodWaste', 'greenWaste', 'textileWaste', 'recyclables',
    'greenWasteOpenAir', 'foodWasteAnaerobic', 'foodWasteOpenAir',
] as const;
export type DashboardCategoryKey = typeof dashboardCategoryKeys[number];
export const defaultDashboardCategories: DashboardCategoryKey[] = ['foodWaste', 'greenWaste', 'textileWaste', 'recyclables'];
export type DashboardMonth = Record<DashboardCategoryKey, number> & {
    month: string;
    monthIndex: number;
    wetWaste: number;
    dryWaste: number;
    wasteComposted: number;
    wasteToLandfill: number;
    totalWeight: number;
};
export type DashboardTab = 'diversion' | 'recycled' | 'breakdown';
export type DashboardBreakdownSelection = Partial<Record<DashboardTab, DashboardCategoryKey[]>>;
export const dashboardBreakdowns: Record<DashboardTab, DashboardCategoryKey[]> = {
    diversion: ['recyclables', 'textileWaste', 'greenWaste', 'foodWasteAnaerobic', 'foodWasteOpenAir'],
    recycled: ['recyclables', 'textileWaste', 'greenWasteOpenAir', 'foodWasteAnaerobic', 'foodWasteOpenAir'],
    breakdown: ['foodWasteOpenAir', 'foodWasteAnaerobic', 'greenWasteOpenAir', 'textileWaste', 'recyclables'],
};
export interface DashboardSummary {
    categoryTotals: Record<DashboardCategoryKey, number>;
    breakdowns: Record<DashboardTab, { monthlyTotals: number[]; grandTotal: number }>;
    months: DashboardMonth[];
    totals: { categories: Partial<Record<DashboardCategoryKey, number>>; grandTotal: number };
}

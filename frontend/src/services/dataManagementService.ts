import { refreshDashboardAfter } from '../utils/dashboardCache';
import type { DashboardBreakdownSelection, DashboardCategoryKey, DashboardSummary } from '../types/dashboardSummary';
import { apiFetch } from "./apiFetch.ts";
import type { ColumnType } from "../types/FieldConfig.ts";
import type {Filter} from "../types/Filter.ts";

export const getAllData = async (page?: number, pageSize?: number, filters?: Filter[]) => {
    const params = new URLSearchParams();
    if (page !== undefined) params.append('page', page.toString());
    if (pageSize !== undefined) params.append('pageSize', pageSize.toString());
    if (filters && filters.length > 0) params.append('filters', JSON.stringify(filters));

    const query = params.toString() ? `?${params.toString()}` : '';
    return apiFetch(`/data-management/${query}`);
};

export const getSummaryByYear = async (year: string, categories?: DashboardCategoryKey[], breakdowns?: DashboardBreakdownSelection): Promise<DashboardSummary> => {
    const params = new URLSearchParams({ year });
    if (categories !== undefined) params.set('categories', categories.join(','));
    if (breakdowns !== undefined) params.set('breakdowns', JSON.stringify(breakdowns));
    return apiFetch(`/data-management/summary?${params}`);
};

export const addData = async (data: any) => {
    return refreshDashboardAfter(apiFetch('/data-management/', {
        method: 'POST',
        body: JSON.stringify(data),
    }), 'waste');
};

export const updateData = async (id: string, data: any) => {
    return refreshDashboardAfter(apiFetch(`/data-management/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    }), 'waste');
};

export const deleteData = async (id: string) => {
    return refreshDashboardAfter(apiFetch(`/data-management/${id}`, {
        method: 'DELETE',
    }), 'waste');
};

export const deleteMultipleData = async (ids: string[]) => {
    return refreshDashboardAfter(apiFetch('/data-management/', {
        method: 'DELETE',
        body: JSON.stringify({ ids }),
    }), 'waste');
};

export const addColumn = async (label: string, type: ColumnType, defaultValue: string | null, unit = '') => {
    return refreshDashboardAfter(apiFetch('/data-management/column', {
        method: 'POST',
        body: JSON.stringify({
            colLabel: label,
            colType: type,
            defaultVal: defaultValue,
            unit
        }),
    }), 'waste');
};

export const deleteColumn = async (colName: string) => {
    return refreshDashboardAfter(apiFetch('/data-management/column', {
        method: 'DELETE',
        body: JSON.stringify({
            colName: colName
        }),
    }), 'waste');
};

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

export const getSummaryByYear = async (year: string) => {
    return apiFetch(`/data-management/summary?year=${year}`);
};

export const addData = async (data: any) => {
    return apiFetch('/data-management/', {
        method: 'POST',
        body: JSON.stringify(data),
    });
};

export const updateData = async (id: string, data: any) => {
    return apiFetch(`/data-management/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
};

export const deleteData = async (id: string) => {
    return apiFetch(`/data-management/${id}`, {
        method: 'DELETE',
    });
};

export const deleteMultipleData = async (ids: string[]) => {
    return apiFetch('/data-management/', {
        method: 'DELETE',
        body: JSON.stringify({ ids }),
    });
};

export const addColumn = async (label: string, type: ColumnType, defaultValue: string | null, unit = '') => {
    return apiFetch('/data-management/column', {
        method: 'POST',
        body: JSON.stringify({
            colLabel: label,
            colType: type,
            defaultVal: defaultValue,
            unit
        }),
    });
};

export const deleteColumn = async (colName: string) => {
    return apiFetch('/data-management/column', {
        method: 'DELETE',
        body: JSON.stringify({
            colName: colName
        }),
    });
};

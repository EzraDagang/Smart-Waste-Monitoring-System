import { getAuthHeaders } from "./authService.ts";
import type { ColumnType } from "../types/FieldConfig.ts";

const API_BASE_URL = 'http://localhost:5000/api';

// Helper function to extract normalized backend error message
const handleResponseError = async (response: Response, defaultMsg: string): Promise<never> => {
    let errorMessage = defaultMsg;

    try {
        const errorData = await response.json();
        if (errorData?.message) {
            errorMessage = errorData.message;
        }
    } catch {
        // Parsing JSON failed (e.g., HTML response from server error)
        errorMessage = `${defaultMsg} (Status: ${response.status})`;
    }

    throw new Error(errorMessage);
};

export const getAllData = async (page?: number, pageSize?: number, filters?: { field: string, operator: string, value: any }[]) => {
    const headers = await getAuthHeaders();
    const url = new URL(`${API_BASE_URL}/data-management/`);
    if (page !== undefined) url.searchParams.append('page', page.toString());
    if (pageSize !== undefined) url.searchParams.append('pageSize', pageSize.toString());
    if (filters && filters.length > 0) url.searchParams.append('filters', JSON.stringify(filters));

    const response = await fetch(url.toString(), { headers });
    if (!response.ok) {
        await handleResponseError(response, "Error fetching waste data");
    }
    return response.json();
};

export const getSummaryByYear = async (year: string) => {
    const response = await fetch(`${API_BASE_URL}/data-management/summary?year=${year}`);
    if (!response.ok) {
        await handleResponseError(response, "Error fetching summary data");
    }
    return response.json();
};

export const addData = async (data: any) => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/data-management/`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        await handleResponseError(response, "Failed to add record");
    }
    return response.json();
};

export const updateData = async (id: string, data: any) => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/data-management/${id}`, {
        method: 'PUT',
        headers: headers,
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        await handleResponseError(response, "Failed to update record");
    }
    return response.json();
};

export const deleteData = async (id: string) => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/data-management/${id}`, {
        method: 'DELETE',
        headers: headers
    });
    if (!response.ok) {
        await handleResponseError(response, "Failed to delete record");
    }
};

export const deleteMultipleData = async (ids: string[]) => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/data-management/`, {
        method: 'DELETE',
        headers: headers,
        body: JSON.stringify({ ids }),
    });
    if (!response.ok) {
        await handleResponseError(response, "Failed to delete multiple records");
    }
};

export const addColumn = async (label: string, type: ColumnType, defaultValue: string | null) => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/data-management/column`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
            colLabel: label,
            colType: type,
            defaultVal: defaultValue
        }),
    });
    if (!response.ok) {
        await handleResponseError(response, "Failed to add column");
    }
};

export const deleteColumn = async (colName: string) => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/data-management/column`, {
        method: 'DELETE',
        headers: headers,
        body: JSON.stringify({
            colName: colName
        }),
    });
    if (!response.ok) {
        await handleResponseError(response, "Failed to delete column");
    }
};
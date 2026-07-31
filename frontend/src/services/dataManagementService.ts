import {getAuthHeaders} from "./authService.ts";

const API_BASE_URL = 'http://localhost:5000/api';

export const getAllData = async (page?: number, pageSize?: number, filters?: { field: string, operator: string, value: any }[]) => {
    const headers = await getAuthHeaders();
    const url = new URL(`${API_BASE_URL}/data-management/`);
    if (page !== undefined) url.searchParams.append('page', page.toString());
    if (pageSize !== undefined) url.searchParams.append('pageSize', pageSize.toString());
    if (filters && filters.length > 0) url.searchParams.append('filters', JSON.stringify(filters));

    const response = await fetch(url.toString(), {headers});
    if(!response.ok) {
        console.error("Error when fetching waste data: " + response.statusText);
        return { data: [], total: 0 };
    }
    return response.json();
};

export const getSummaryByYear = async (year: string) => {
    const response = await fetch(`${API_BASE_URL}/data-management/summary?year=${year}`);
    if(!response.ok) {
        console.error("Error when fetching summary data: " + response.statusText);
        return []
    }
    return response.json();
};

export const addData = async (data: any, userEmail?: string) => {
    const response = await fetch(`${API_BASE_URL}/data-management/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(userEmail && { 'x-user-email': userEmail })
        },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        throw new Error(`Failed to add record: ${response.statusText}`);
    }
    return response.json();
};

export const updateData = async (id: string, data: any, userEmail?: string) => {
    const response = await fetch(`${API_BASE_URL}/data-management/${id}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            ...(userEmail && { 'x-user-email': userEmail })
        },
        body: JSON.stringify(data),
    });
    if (!response.ok) {
        throw new Error(`Failed to update record: ${response.statusText}`);
    }
    return response.json();
};

export const deleteData = async (id: string, userEmail?: string) => {
    const response = await fetch(`${API_BASE_URL}/data-management/${id}`, {
        method: 'DELETE',
        headers: {
            ...(userEmail && { 'x-user-email': userEmail })
        }
    });
    if (!response.ok) {
        throw new Error(`Failed to delete record: ${response.statusText}`);
    }
};

export const deleteMultipleData = async (ids: string[], userEmail?: string) => {
    const response = await fetch(`${API_BASE_URL}/data-management/`, {
        method: 'DELETE',
        headers: {
            'Content-Type': 'application/json',
            ...(userEmail && { 'x-user-email': userEmail })
        },
        body: JSON.stringify({ ids }),
    });
    if (!response.ok) {
        throw new Error(`Failed to delete multiple records: ${response.statusText}`);
    }
};

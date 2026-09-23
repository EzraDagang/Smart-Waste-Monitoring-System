import {getAuthHeaders} from "./authService.ts";
import type {AuditLogApiResponse} from "../types/AuditLog.ts";
import type {Pagination} from "../types/Pagination.ts";

const API_BASE_URL = 'http://localhost:5000/api';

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

export const getAuditLogs = async (page?: number, pageSize?: number, filters?: any) => {
    let url = `${API_BASE_URL}/audit/?`;
    if (page) url += `page=${page}&`;
    if (pageSize) url += `pageSize=${pageSize}&`;
    if (filters) url += `filters=${JSON.stringify(filters)}`;

    const response = await fetch(url, {
        headers: await getAuthHeaders()
    });
    if (!response.ok) {
        await handleResponseError(response, "Unexpected error occurred.");
    }

    return await response.json() as Pagination<AuditLogApiResponse[]>;

};

export const restoreRecords = async (ids: string[], logId: string) => {
    const response = await fetch(`${API_BASE_URL}/audit/restore`, {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ ids, logId}),
    });
    if (!response.ok) {
        await handleResponseError(response, "Unexpected error occurred.");
    }
    return await response.json();
};

export const restoreColumn = async (columnName: string, logId: string) => {
    const response = await fetch(`${API_BASE_URL}/audit/restore-column`, {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({columnName, logId}),
    });
    if (!response.ok) {
        await handleResponseError(response, "Unexpected error occurred.");
    }
    return await response.json();
}



import {getAuthHeaders} from "./authService.ts";

const API_BASE_URL = 'http://localhost:5000/api';

export const getAuditLogs = async (page?: number, pageSize?: number, filters?: any) => {
    let url = `${API_BASE_URL}/audit/?`;
    if (page) url += `page=${page}&`;
    if (pageSize) url += `pageSize=${pageSize}&`;
    if (filters) url += `filters=${JSON.stringify(filters)}`;

    const response = await fetch(url, {
        headers: await getAuthHeaders()
    });
    if (!response.ok) {
        throw new Error('Failed to fetch audit logs');
    }

    return response.json();
};

export const restoreRecords = async (ids: string[], logId: string, performedBy: string) => {
    const response = await fetch(`${API_BASE_URL}/audit/restore`, {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ ids, logId, performedBy }),
    });
    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to restore records');
    }
    return response.json();
};


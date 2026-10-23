import { apiFetch } from "./apiFetch.ts";
import type { AuditLogApiResponse } from "../types/AuditLog.ts";
import type { Pagination } from "../types/Pagination.ts";
import type {Filter} from "../types/Filter.ts";

export const getAuditLogs = async (page?: number, pageSize?: number, filters?: Filter[]) => {
    const params = new URLSearchParams();
    if (page) params.append('page', page.toString());
    if (pageSize) params.append('pageSize', pageSize.toString());
    if (filters) params.append('filters', JSON.stringify(filters));

    const query = params.toString() ? `?${params.toString()}` : '';
    return apiFetch(`/audit/${query}`) as Promise<Pagination<AuditLogApiResponse[]>>;
};

export const restoreRecords = async (ids: string[], logId: string) => {
    return apiFetch('/audit/restore', {
        method: 'POST',
        body: JSON.stringify({ ids, logId }),
    });
};

export const restoreColumn = async (columnName: string, logId: string) => {
    return apiFetch('/audit/restore-column', {
        method: 'POST',
        body: JSON.stringify({ columnName, logId }),
    });
};

export const deleteRecordsPermanently = async (logId: string) => {
    return apiFetch('/audit/delete-records-permanently', {
        method: 'POST',
        body: JSON.stringify({ logId }),
    });
};

export const deleteColumnPermanently = async (logId: string) => {
    return apiFetch('/audit/delete-column-permanently', {
        method: 'POST',
        body: JSON.stringify({ logId }),
    });
};

import { refreshDashboardAfter } from '../utils/dashboardCache';
import { apiFetch } from "./apiFetch.ts";
import type { SubmissionAnomaly } from "../types/SubmissionAnomaly.ts";
import type {Filter} from "../types/Filter.ts";

export const updateSubmissionStatus = async (id: string, status: 'Approved' | 'Rejected', userEmail?: string) => {
    return refreshDashboardAfter(apiFetch(`/submissions/${id}/status`, {
        method: 'PUT',
        headers: {
            ...(userEmail && { 'x-user-email': userEmail })
        },
        body: JSON.stringify({ status }),
    }), 'waste');
};

export const submitData = async (data: any, submittedBy?: string) => {
    return refreshDashboardAfter(apiFetch('/submissions/', {
        method: 'POST',
        headers: {
            ...(submittedBy && { 'x-user-email': submittedBy })
        },
        body: JSON.stringify(data),
    }), 'waste');
};

export const getAllSubmissions = async (filters?: Filter[]) => {
    const params = new URLSearchParams();

    if (filters && filters.length > 0) {
        const validFilters = filters.filter(f => f.field && f.value !== undefined && f.value !== '');
        if (validFilters.length > 0) {
            params.append('filters', JSON.stringify(validFilters));
        }
    }

    const queryString = params.toString();
    const endpoint = queryString ? `/submissions?${queryString}` : '/submissions';

    return apiFetch(endpoint);
};

export const fetchPendingSubmissions = async () => {
    return apiFetch('/submissions/pending');
};

export const getSubmissionById = async (id: string) => {
    return apiFetch(`/submissions/${id}`);
};

export const getBatchSubmissions = async (batchId: string) => {
    return apiFetch(`/submissions/batch/${batchId}`);
};

export const getAnomaliesBySubmissionId = async (submissionId: string): Promise<SubmissionAnomaly[]> => {
    return apiFetch(`/submission-anomalies/submission/${submissionId}`);
};

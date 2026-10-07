import { apiFetch } from "./apiFetch.ts";
import type { SubmissionAnomaly } from "../types/SubmissionAnomaly.ts";

export const updateSubmissionStatus = async (id: string, status: 'Approved' | 'Rejected', userEmail?: string) => {
    return apiFetch(`/submissions/${id}/status`, {
        method: 'PUT',
        headers: {
            ...(userEmail && { 'x-user-email': userEmail })
        },
        body: JSON.stringify({ status }),
    });
};

export const submitData = async (data: any, submittedBy?: string) => {
    return apiFetch('/submissions/', {
        method: 'POST',
        headers: {
            ...(submittedBy && { 'x-user-email': submittedBy })
        },
        body: JSON.stringify(data),
    });
};

export const getAllSubmissions = async (submittedBy?: string) => {
    const params = new URLSearchParams();
    if (submittedBy) params.append('submitted_by', submittedBy);

    const query = params.toString() ? `?${params.toString()}` : '';
    return apiFetch(`/submissions/${query}`);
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

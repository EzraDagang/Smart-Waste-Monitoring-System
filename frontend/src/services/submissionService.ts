import {getAuthHeaders} from "./authService.ts";
import type {SubmissionAnomaly} from "../types/SubmissionAnomaly.ts";

const API_BASE_URL = 'http://localhost:5000/api';

export const updateSubmissionStatus = async (id: string, status: 'Approved' | 'Rejected', userEmail?: string) => {
    const response = await fetch(`${API_BASE_URL}/submissions/${id}/status`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            ...(userEmail && { 'x-user-email': userEmail })
        },
        body: JSON.stringify({ status }),
    });
    if (!response.ok) {
        throw new Error('Failed to update submission status');
    }
    return response.json();
};

export const submitData = async (data: any, submittedBy?: string) => {
    const payload = {
        ...data,
    };
    const response = await fetch(`${API_BASE_URL}/submissions/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(submittedBy && { 'x-user-email': submittedBy })
        },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        throw new Error('Failed to submit data');
    }
    return response.json();
};

export const getAllSubmissions = async (submittedBy?: string) => {
    const url = new URL(`${API_BASE_URL}/submissions/`);
    if (submittedBy) {
        url.searchParams.append('submitted_by', submittedBy);
    }
    const response = await fetch(url.toString());
    if (!response.ok) {
        throw new Error('Failed to fetch submissions');
    }
    return response.json();
};

export const fetchPendingSubmissions = async () => {
    const response = await fetch(`${API_BASE_URL}/submissions/pending`);
    if (!response.ok) {
        throw new Error('Failed to fetch pending submissions');
    }
    return response.json();
};

export const getSubmissionById = async (id: string) => {
    const response = await fetch(`${API_BASE_URL}/submissions/${id}`);
    if (!response.ok) {
        throw new Error('Failed to fetch submission');
    }
    return response.json();
};

export const getBatchSubmissions = async (batchId: string) => {
    const response = await fetch(`${API_BASE_URL}/submissions/batch/${batchId}`);
    if (!response.ok) {
        throw new Error('Failed to fetch batch submissions');
    }
    return response.json();
};

export const getAnomaliesBySubmissionId = async (submissionId: string): Promise<SubmissionAnomaly[]> => {
    const response = await fetch(`${API_BASE_URL}/submission-anomalies/submission/${submissionId}`,{
        headers: await getAuthHeaders()
    });
    if (!response.ok) {
        throw new Error('Failed to fetch anomalies');
    }
    return response.json();
};

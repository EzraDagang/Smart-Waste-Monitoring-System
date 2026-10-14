import { supabase } from '../config/supabaseClient';

export const API_BASE_URL = 'http://localhost:5000/api';

export class ApiError extends Error {
    public readonly success = false;
    public readonly errorType: string;
    public readonly statusCode: number;
    public readonly details?: any;

    constructor(errorType: string, statusCode: number, message: string, details?: any) {
        super(message);
        this.name = 'ApiError';
        this.errorType = errorType;
        this.statusCode = statusCode;
        this.details = details;
        Object.setPrototypeOf(this, new.target.prototype);
    }
}

const handleResponseError = async (response: Response, defaultMsg: string): Promise<never> => {
    let errorType = "UNKNOWN_ERROR";
    let message = defaultMsg;
    let details;

    try {
        const errorData = await response.json();
        if (errorData?.message) {
            message = errorData.message;
        }
        errorType = errorData.errorType || errorData.code || "UNKNOWN_ERROR";
        details = errorData;
    } catch {
        message = `${defaultMsg} (Status: ${response.status})`;
    }

    throw new ApiError(errorType, response.status, message, details);
};

export const apiFetch = async (endpoint: string, options: RequestInit = {}) => {
    const { data: { session } } = await supabase.auth.getSession();

    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(session?.access_token && { 'Authorization': `Bearer ${session.access_token}` }),
        ...(options.headers as Record<string, string> || {}),
    };

    const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
    const response = await fetch(url, { ...options, headers });

    if (!response.ok) {
        await handleResponseError(response, `Request failed: ${response.status}`);
    }
    if (response.status === 204 || response.headers.get('content-length') === '0') {
        return null;
    }
    return response.json();
};

import { supabase } from '../config/supabaseClient';

export const API_BASE_URL: string =
    import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');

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

// B05: leave Content-Type unset so the browser supplies the multipart boundary.
export const apiFetchMultipart = async <T>(endpoint: string, formData: FormData): Promise<T> => {
    const {data: {session}} = await supabase.auth.getSession();
    const headers = new Headers();
    if (session?.access_token) headers.set('Authorization', `Bearer ${session.access_token}`);
    const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
    const response = await fetch(url, {method: 'POST', headers, body: formData});
    if (!response.ok) await handleResponseError(response, `Upload failed: ${response.status}`);
    return response.json();
};

// B06: errors must be parsed before the response is consumed as a download.
export const apiFetchBlob = async (endpoint: string, options: RequestInit = {}): Promise<{blob: Blob; filename: string}> => {
    const {data: {session}} = await supabase.auth.getSession();
    const headers = new Headers(options.headers);
    headers.set('Content-Type', 'application/json');
    if (session?.access_token) headers.set('Authorization', `Bearer ${session.access_token}`);
    const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
    const response = await fetch(url, {...options, headers});
    if (!response.ok) await handleResponseError(response, `Download failed: ${response.status}`);

    const disposition = response.headers.get('Content-Disposition') ?? '';
    let filename = 'report.docx';
    const extended = /(?:^|;)\s*filename\*\s*=\s*(?:"([^"]*)"|([^;]*))/i.exec(disposition);
    const ordinary = /(?:^|;)\s*filename\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^;]*))/i.exec(disposition);
    if (ordinary) filename = ordinary[1]?.replace(/\\(.)/g, '$1') || ordinary[2]?.trim() || filename;
    if (extended) {
        const value = (extended[1] ?? extended[2]).trim();
        const utf8 = /^UTF-8'[^']*'(.*)$/i.exec(value);
        if (utf8) {
            try {
                filename = decodeURIComponent(utf8[1]) || filename;
            } catch {
                // A malformed extended value falls back to the ordinary filename.
            }
        }
    }
    return {blob: await response.blob(), filename};
};

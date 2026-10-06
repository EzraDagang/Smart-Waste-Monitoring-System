import {supabase} from '../config/supabaseClient';
import type {FieldConfigAPIResponse} from "../types/FieldConfig.ts";

const API_BASE_URL = 'http://localhost:5000/api';

const getAuthHeaders = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return {
        'Content-Type': 'application/json',
        ...(session?.access_token && { 'Authorization': `Bearer ${session.access_token}` })
    };
};

export const getConfig = async (key: string) => {
    const response = await fetch(`${API_BASE_URL}/config/${key}`);
    if (!response.ok) {
        throw new Error('Failed to fetch config');
    }
    return await response.json();
};

export const updateConfig = async (key: string, value: any) => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/config/${key}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ value }),
    });
    if (!response.ok) {
        throw new Error('Failed to update config');
    }
    return await response.json();
};

export const getColumnConfig = async () => {
    const response = await fetch(`${API_BASE_URL}/config/column`);
    if (!response.ok) {
        console.error('Failed to fetch column config');
        throw new Error('Failed to fetch config');
    }

    return await response.json() as FieldConfigAPIResponse[];
}

export const toggleFormConfig = async(colName: string) => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/config/form`, {
        method: 'POST',
        headers,
        body: JSON.stringify({colName: colName}),
    });
    const result: FieldConfigAPIResponse[] = await response.json()
    console.log(result)
    if (!response.ok) {
        throw new Error('Failed to update config');
    }
    return result;
}



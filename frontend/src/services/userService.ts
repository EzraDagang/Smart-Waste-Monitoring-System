import { supabase } from '../config/supabaseClient';

const API_BASE_URL = 'http://localhost:5000/api/users';

/**
 * Helper to get the current session token for authorized requests
 */
const getAuthHeaders = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    
    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };
};

export const fetchAllAccounts = async () => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/`, { headers });
    
    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to fetch accounts');
    }
    
    return response.json();
};

export const provisionAccount = async (payload: { email: string; role: string; password?: string }) => {
    const headers = await getAuthHeaders();
    
    // We provide a default password if none is given, as the backend/supabase requires it
    const finalPayload = {
        ...payload,
        password: payload.password || 'TemporaryPassword123!' // User should change this later
    };

    const response = await fetch(`${API_BASE_URL}/provision`, {
        method: 'POST',
        headers,
        body: JSON.stringify(finalPayload),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to provision account');
    }

    return response.json();
};

export const updateAccount = async (id: string, payload: { email?: string; role?: string }) => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/${id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update account');
    }

    return response.json();
};

export const deleteAccount = async (id: string) => {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/${id}`, {
        method: 'DELETE',
        headers
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete account');
    }

    return response.json();
};

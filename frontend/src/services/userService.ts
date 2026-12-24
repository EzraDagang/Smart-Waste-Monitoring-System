import { refreshDashboardAfter } from '../utils/dashboardCache';
import { apiFetch } from "./apiFetch.ts";

export const fetchAllAccounts = async () => {
    return apiFetch('/users/');
};

export const getPtjCount = async (): Promise<{ count: number }> => {
    return apiFetch('/users/ptj-count');
};

export const provisionAccount = async (payload: { email: string; role: string; password?: string }) => {
    const finalPayload = {
        ...payload,
        password: payload.password || 'TemporaryPassword123!'
    };

    return refreshDashboardAfter(apiFetch('/users/provision', {
        method: 'POST',
        body: JSON.stringify(finalPayload),
    }), 'accounts');
};

export const updateAccount = async (id: string, payload: { email?: string; role?: string }) => {
    return refreshDashboardAfter(apiFetch(`/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
    }), 'accounts');
};

export const deleteAccount = async (id: string) => {
    return refreshDashboardAfter(apiFetch(`/users/${id}`, {
        method: 'DELETE',
    }), 'accounts');
};

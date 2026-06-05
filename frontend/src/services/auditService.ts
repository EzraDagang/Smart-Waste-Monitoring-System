const API_BASE_URL = 'http://localhost:5000/api';

export const getAuditLogs = async () => {
    const response = await fetch(`${API_BASE_URL}/audit/`);
    if (!response.ok) {
        throw new Error('Failed to fetch audit logs');
    }
    return response.json();
};


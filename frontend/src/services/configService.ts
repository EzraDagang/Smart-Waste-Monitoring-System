const API_BASE_URL = 'http://localhost:5000/api';

export const getConfig = async (key: string) => {
    const response = await fetch(`${API_BASE_URL}/config/${key}`);
    if (!response.ok) {
        throw new Error('Failed to fetch config');
    }
    return response.json();
};

export const updateConfig = async (key: string, value: any) => {
    const response = await fetch(`${API_BASE_URL}/config/${key}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ value }),
    });
    if (!response.ok) {
        throw new Error('Failed to update config');
    }
    return response.json();
};

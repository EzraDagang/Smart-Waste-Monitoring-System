const API_BASE_URL = 'http://localhost:5000/api';

export const getSummaryByYear = async (year: string) => {
    const response = await fetch(`${API_BASE_URL}/data-management/summary?year=${year}`);
    if(!response.ok) {
        console.error("Error when fetching summary data: " + response.statusText);
        return []
    }
    return response.json();
};

export const getAllData = async () => {
    const response = await fetch(`${API_BASE_URL}/data-management/`);
    if(!response.ok) {
        console.error("Error when fetching waste data: " + response.statusText);
        return []
    }
    return response.json();
};

export const addData = async (data: any) => {
    const response = await fetch(`${API_BASE_URL}/data-management/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    return response.json();
};

export const updateData = async (id: string, data: any) => {
    const response = await fetch(`${API_BASE_URL}/data-management/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    return response.json();
};

export const deleteData = async (id: string) => {
    await fetch(`${API_BASE_URL}/data-management/${id}`, { method: 'DELETE' });
};

export const deleteMultipleData = async (ids: string[]) => {
    await fetch(`${API_BASE_URL}/data-management/`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
    });
};

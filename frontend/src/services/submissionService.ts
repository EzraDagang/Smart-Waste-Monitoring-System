const API_BASE_URL = 'http://localhost:5000/api';

export const    getAllSubmissions = async () => {
    const response = await fetch(`${API_BASE_URL}/submissions/`);
    if (!response.ok) {
        throw new Error('Failed to fetch submissions');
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

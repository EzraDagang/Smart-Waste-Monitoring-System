const API_BASE_URL = 'http://localhost:5000/api';

export const updateSubmissionStatus = async (id: string, status: 'Approved' | 'Rejected') => {
    const response = await fetch(`${API_BASE_URL}/submissions/${id}/status`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
    });
    if (!response.ok) {
        throw new Error('Failed to update submission status');
    }
    return response.json();
};

export const submitData = async (data: any) => {
    const payload = {
        ...data,
        submitted_by: 'HazimNidzam'
    };
    const response = await fetch(`${API_BASE_URL}/submissions/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    });
    if (!response.ok) {
        throw new Error('Failed to submit data');
    }
    return response.json();
};

export const getAllSubmissions = async () => {
    const response = await fetch(`${API_BASE_URL}/submissions/`);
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

import { apiFetch } from './apiFetch';

export type FillStatus = 'Low' | 'Moderate' | 'High' | 'Full';
export type CollectionPoint = {
    id: string;
    name: string;
    ptj: string;
    location: string;
    ownerEmail: string;
    capacityLitres: number;
    thresholdPercent: number;
    fillLevel: number;
    status: FillStatus;
    readyForCollection: boolean;
    notReadyReason: string | null;
    updatedAt: string;
};
export type NewCollectionPoint = Pick<CollectionPoint, 'name' | 'ptj' | 'location' | 'ownerEmail' | 'capacityLitres' | 'thresholdPercent' | 'fillLevel'>;

export const getCollectionPoints = (filters: { search?: string; status?: string; ptj?: string } = {}): Promise<CollectionPoint[]> => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    return apiFetch(`/collection-points${params.size ? `?${params}` : ''}`);
};
export const getMyCollectionPoints = (): Promise<CollectionPoint[]> => apiFetch('/collection-points/mine');
export const createCollectionPoint = (input: NewCollectionPoint): Promise<CollectionPoint> =>
    apiFetch('/collection-points', { method: 'POST', body: JSON.stringify(input) });
export const deleteCollectionPoint = (id: string): Promise<null> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const updateCollectionLevel = (id: string, input: { fillLevel: number; readyForCollection: boolean; notReadyReason: string | null }): Promise<CollectionPoint> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}/level`, { method: 'PATCH', body: JSON.stringify(input) });
export const markCollectionPointCollected = (id: string): Promise<CollectionPoint> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}/collected`, { method: 'PATCH' });

import { apiFetch } from './apiFetch';

export type FillStatus = 'Low' | 'Moderate' | 'High' | 'Full';
export type CollectionPoint = {
    id: string;
    name: string;
    capacityLitres: number | null;
    fillLevel: number;
    status: FillStatus;
    readyForCollection: boolean;
    notReadyReason: string | null;
    isActive: boolean;
    label: string;
};
export type NewCollectionPoint = { name: string; label: string; capacityLitres: number; fillLevel: number; userIds?: string[] };
export type AssignableUser = { id: string; email: string };
export type PointAssignment = AssignableUser & { collectionPointId: number };

export const getCollectionPoints = (filters: { search?: string; status?: string } = {}): Promise<CollectionPoint[]> => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    return apiFetch(`/collection-points${params.size ? `?${params}` : ''}`);
};
export const getMyCollectionPoints = (): Promise<CollectionPoint[]> => apiFetch('/collection-points/mine');

export const createCollectionPoint = (input: NewCollectionPoint): Promise<CollectionPoint> =>
    apiFetch('/collection-points', { method: 'POST', body: JSON.stringify(input) });
export const updateCollectionPointData = (id: string, input: Partial<Pick<NewCollectionPoint, 'name' | 'label' | 'capacityLitres' | 'userIds'>>): Promise<CollectionPoint> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) });
export const deleteCollectionPoint = (id: string): Promise<null> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const activateCollectionPoint = (id: string): Promise<CollectionPoint> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}/activate`, { method: 'PATCH' });
export const getDeactivationKpiTargets = (id: string): Promise<{ id: number; title: string }[]> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}/deactivation-kpi-targets`);
export const deactivateCollectionPoint = (id: string): Promise<CollectionPoint> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}/deactivate`, { method: 'PATCH' });
export const updateCollectionLevel = (id: string, input: { fillLevel: number; readyForCollection: boolean; notReadyReason: string | null }): Promise<CollectionPoint> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}/level`, { method: 'PATCH', body: JSON.stringify(input) });
export const markCollectionPointCollected = (id: string): Promise<CollectionPoint> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}/collected`, { method: 'PATCH' });
export const searchAssignableUsers = (search: string): Promise<AssignableUser[]> =>
    apiFetch(`/collection-points/assignable-users?search=${encodeURIComponent(search)}`);
export const getPointAssignments = (id: string): Promise<AssignableUser[]> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}/assignments`);
export const getAllPointAssignments = (): Promise<PointAssignment[]> =>
    apiFetch('/collection-points/assignments');
export const assignPointUser = (id: string, userId: string): Promise<AssignableUser> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}/assignments`, { method: 'POST', body: JSON.stringify({ userId }) });
export const unassignPointUser = (id: string, userId: string): Promise<null> =>
    apiFetch(`/collection-points/${encodeURIComponent(id)}/assignments/${encodeURIComponent(userId)}`, { method: 'DELETE' });

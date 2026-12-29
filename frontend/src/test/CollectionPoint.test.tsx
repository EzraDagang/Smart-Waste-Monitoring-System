// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CollectionPoint from '../pages/CollectionPoint';
import { NotificationProvider } from '../context/NotificationContext';
import { useCollectionPoints } from '../hooks/useCollectionPoint.ts';
import {
    activateCollectionPoint, assignPointUser, createCollectionPoint, deactivateCollectionPoint, getAllPointAssignments, getCollectionPoints, getPointAssignments,
    getDeactivationKpiTargets, searchAssignableUsers, unassignPointUser, updateCollectionPointData,
} from '../services/collectionService';

vi.mock('../services/collectionService', () => ({
    assignPointUser: vi.fn(),
    activateCollectionPoint: vi.fn(),
    createCollectionPoint: vi.fn(),
    deactivateCollectionPoint: vi.fn(),
    deleteCollectionPoint: vi.fn(),
    getAllPointAssignments: vi.fn(),
    getCollectionPoints: vi.fn(),
    getDeactivationKpiTargets: vi.fn(),
    getPointAssignments: vi.fn(),
    searchAssignableUsers: vi.fn(),
    unassignPointUser: vi.fn(),
    updateCollectionPointData: vi.fn(),
}));
vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ role: 'super_admin' }),
}));
vi.mock('../hooks/useCollectionPoint.ts', () => ({
    useCollectionPoints: vi.fn(() => ({ sync: vi.fn() })),
}));

const point = {
    id: 'point-1', name: 'Main Gate', capacityLitres: 660, fillLevel: 20,
    status: 'Low' as const, readyForCollection: false, notReadyReason: null,
    isActive: true, label: 'Main Gate',
};
const user = { id: 'user-1', email: 'ptj@example.com' };

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(useCollectionPoints).mockReturnValue({
        sync: vi.fn(), data: [], allPoints: [], activePoints: [], isLoading: false,
    });
    vi.mocked(getCollectionPoints).mockResolvedValue([point]);
    vi.mocked(getAllPointAssignments).mockResolvedValue([]);
    vi.mocked(getPointAssignments).mockResolvedValue([]);
    vi.mocked(getDeactivationKpiTargets).mockResolvedValue([]);
    vi.mocked(searchAssignableUsers).mockResolvedValue([user]);
    vi.mocked(assignPointUser).mockResolvedValue(user);
    vi.mocked(unassignPointUser).mockResolvedValue(null);
    vi.mocked(updateCollectionPointData).mockResolvedValue(point);
    vi.mocked(createCollectionPoint).mockResolvedValue(point);
    vi.mocked(deactivateCollectionPoint).mockResolvedValue({ ...point, isActive: false });
    vi.mocked(activateCollectionPoint).mockResolvedValue(point);
});

describe('CollectionPoint activation tabs', () => {
    const inactive = { ...point, id: 'point-2', name: 'Back Gate', isActive: false };

    it('shows only active points and offers deactivation instead of deletion', async () => {
        vi.mocked(getCollectionPoints).mockResolvedValue([point, inactive]);
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        expect(await screen.findByText(point.name)).toBeTruthy();
        expect(screen.queryByText(inactive.name)).toBeNull();
        expect(screen.getByRole('button', { name: 'Deactivate' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
        expect(await screen.findByText(`Deactivate this collection point: ${point.name}?`)).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'KPI targets that will be archived' })).toBeNull();
    });

    it('disables deactivation during the preview and lists affected targets before confirmation', async () => {
        let resolvePreview!: (targets: Awaited<ReturnType<typeof getDeactivationKpiTargets>>) => void;
        vi.mocked(getDeactivationKpiTargets).mockReturnValueOnce(new Promise(resolve => { resolvePreview = resolve; }));
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        fireEvent.click(await screen.findByRole('button', { name: 'Deactivate' }));

        const pending = screen.getByRole('button', { name: 'Checking KPI targets…' }) as HTMLButtonElement;
        expect(pending.disabled).toBe(true);
        expect(getDeactivationKpiTargets).toHaveBeenCalledWith(point.id);
        expect(screen.queryByRole('dialog')).toBeNull();

        resolvePreview([{ id: 1, title: 'Recycling goal' }, { id: 2, title: 'Waste reduction goal' }]);
        await screen.findByRole('dialog');
        expect(screen.getByRole('heading', { name: 'KPI targets that will be archived' })).toBeTruthy();
        expect(screen.getAllByRole('listitem').map(item => item.textContent))
            .toEqual(['Recycling goal', 'Waste reduction goal']);
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(deactivateCollectionPoint).not.toHaveBeenCalled();
    });

    it('allows retrying a failed preview without deactivating the point', async () => {
        vi.mocked(getDeactivationKpiTargets).mockRejectedValueOnce(new Error('Could not load KPI targets.'));
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        fireEvent.click(await screen.findByRole('button', { name: 'Deactivate' }));

        expect(await screen.findByText('Could not load KPI targets.')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
        expect(deactivateCollectionPoint).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
        expect(await screen.findByRole('button', { name: 'Confirm' })).toBeTruthy();
    });

    it('shows inactive points in their own tab with only an activate action', async () => {
        vi.mocked(getCollectionPoints).mockResolvedValue([point, inactive]);
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        await screen.findByText(point.name);
        fireEvent.click(screen.getByRole('button', { name: 'Deactivated' }));
        expect(screen.getByText(inactive.name)).toBeTruthy();
        expect(screen.queryByText(point.name)).toBeNull();
        expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Deactivate' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Activate' }));
        await waitFor(() => expect(activateCollectionPoint).toHaveBeenCalledWith(inactive.id));
    });

    it('deactivates a confirmed point and moves it out of the active tab', async () => {
        vi.mocked(getCollectionPoints).mockResolvedValueOnce([point])
            .mockResolvedValueOnce([{ ...point, isActive: false }]);
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        fireEvent.click(await screen.findByRole('button', { name: 'Deactivate' }));
        const confirm = await screen.findByRole('button', { name: 'Confirm' }, { timeout: 5000 });
        fireEvent.click(confirm);
        await waitFor(() => expect(deactivateCollectionPoint).toHaveBeenCalledWith(point.id));
        await waitFor(() => expect(screen.queryByText(point.name)).toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Deactivated' }));
        expect(await screen.findByText(point.name)).toBeTruthy();
    }, 10000);

    it('moves an activated point back to the active tab after refresh', async () => {
        vi.mocked(getCollectionPoints).mockResolvedValueOnce([inactive])
            .mockResolvedValueOnce([{ ...inactive, isActive: true }]);
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        fireEvent.click(screen.getByRole('button', { name: 'Deactivated' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Activate' }));
        await waitFor(() => expect(activateCollectionPoint).toHaveBeenCalledWith(inactive.id));
        await waitFor(() => expect(screen.queryByText(inactive.name)).toBeNull());
        fireEvent.click(screen.getByRole('button', { name: 'Active' }));
        expect(await screen.findByText(inactive.name)).toBeTruthy();
    });
});
afterEach(cleanup);

describe('CollectionPoint assignments', () => {
    it('stages assignment changes until the point is saved', async () => {
        vi.mocked(getPointAssignments).mockResolvedValueOnce([]).mockResolvedValueOnce([user]).mockResolvedValueOnce([]);
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
        fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'ptj' } });
        fireEvent.click(await screen.findByRole('button', { name: user.email }));
        expect(assignPointUser).not.toHaveBeenCalled();
        fireEvent.click(await screen.findByRole('button', { name: /Remove ptj@example.com/ }));
        expect(unassignPointUser).not.toHaveBeenCalled();
        expect(updateCollectionPointData).not.toHaveBeenCalled();
    });

    it('saves point details together with assignment IDs', async () => {
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }));
        await waitFor(() => expect(updateCollectionPointData).toHaveBeenCalledWith(point.id, {
            name: point.name, label: point.label, capacityLitres: point.capacityLitres, userIds: [],
        }));
    });

    it('includes selected PTJs in the create request and shows emails without IDs', async () => {
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        fireEvent.click(await screen.findByRole('button', { name: 'Add Collection Point' }));
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ptj' } });
        fireEvent.click(await screen.findByRole('button', { name: user.email }));
        await screen.findByRole('button', { name: `Remove ${user.email}` });
        expect(screen.getByText(user.email)).toBeTruthy();
        expect(screen.queryByText(user.id)).toBeNull();
        fireEvent.change(screen.getByLabelText('Collection Point Name'), { target: { value: 'New point' } });
        fireEvent.change(screen.getByLabelText('Collection Point Label'), { target: { value: 'New label' } });
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        await waitFor(() => expect(createCollectionPoint).toHaveBeenCalledWith({
            name: 'New point', label: 'New label', capacityLitres: 660, fillLevel: 0, userIds: [user.id],
        }));
        expect(assignPointUser).not.toHaveBeenCalled();
    });

    it('removes a PTJ from the new point before the transactional create request', async () => {
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        fireEvent.click(await screen.findByRole('button', { name: 'Add Collection Point' }));
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ptj' } });
        fireEvent.click(await screen.findByRole('button', { name: user.email }));
        fireEvent.click(await screen.findByRole('button', { name: `Remove ${user.email}` }));
        await waitFor(() => expect(screen.queryByRole('button', { name: `Remove ${user.email}` })).toBeNull());
        fireEvent.change(screen.getByLabelText('Collection Point Name'), { target: { value: 'New point' } });
        fireEvent.change(screen.getByLabelText('Collection Point Label'), { target: { value: 'New label' } });
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        await waitFor(() => expect(createCollectionPoint).toHaveBeenCalledWith({
            name: 'New point', label: 'New label', capacityLitres: 660, fillLevel: 0, userIds: [],
        }));
        expect(unassignPointUser).not.toHaveBeenCalled();
    });

    it('displays assigned PTJ emails in the collection points table', async () => {
        vi.mocked(getAllPointAssignments).mockResolvedValue([{ collectionPointId: 1, ...user }]);
        vi.mocked(getCollectionPoints).mockResolvedValue([{ ...point, id: '1' }]);
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        expect(await screen.findByText(user.email)).toBeTruthy();
        expect(screen.queryByText(user.id)).toBeNull();
    });
});

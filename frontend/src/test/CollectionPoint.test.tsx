// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CollectionPoint from '../pages/CollectionPoint';
import { NotificationProvider } from '../context/NotificationContext';
import {
    assignPointUser, createCollectionPoint, getAllPointAssignments, getCollectionPoints, getPointAssignments,
    searchAssignableUsers, unassignPointUser, updateCollectionPointData,
} from '../services/collectionService';

vi.mock('../services/collectionService', () => ({
    assignPointUser: vi.fn(),
    createCollectionPoint: vi.fn(),
    deleteCollectionPoint: vi.fn(),
    getAllPointAssignments: vi.fn(),
    getCollectionPoints: vi.fn(),
    getPointAssignments: vi.fn(),
    searchAssignableUsers: vi.fn(),
    unassignPointUser: vi.fn(),
    updateCollectionPointData: vi.fn(),
}));
vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ role: 'super_admin' }),
}));

const point = {
    id: 'point-1', name: 'Main Gate', capacityLitres: 660, fillLevel: 20,
    status: 'Low' as const, readyForCollection: false, notReadyReason: null,
};
const user = { id: 'user-1', email: 'ptj@example.com' };

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCollectionPoints).mockResolvedValue([point]);
    vi.mocked(getAllPointAssignments).mockResolvedValue([]);
    vi.mocked(getPointAssignments).mockResolvedValue([]);
    vi.mocked(searchAssignableUsers).mockResolvedValue([user]);
    vi.mocked(assignPointUser).mockResolvedValue(user);
    vi.mocked(unassignPointUser).mockResolvedValue(null);
    vi.mocked(updateCollectionPointData).mockResolvedValue(point);
    vi.mocked(createCollectionPoint).mockResolvedValue(point);
});
afterEach(cleanup);

describe('CollectionPoint assignments', () => {
    it('assigns on Add and unassigns on Remove without saving point data', async () => {
        vi.mocked(getPointAssignments).mockResolvedValueOnce([]).mockResolvedValueOnce([user]).mockResolvedValueOnce([]);
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
        fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'ptj' } });
        fireEvent.click(await screen.findByRole('button', { name: user.email }));
        await waitFor(() => expect(assignPointUser).toHaveBeenCalledWith(point.id, user.id));
        fireEvent.click(await screen.findByRole('button', { name: /Remove ptj@example.com/ }));
        await waitFor(() => expect(unassignPointUser).toHaveBeenCalledWith(point.id, user.id));
        expect(updateCollectionPointData).not.toHaveBeenCalled();
    });

    it('saves only point details, not assignment IDs', async () => {
        render(<NotificationProvider><CollectionPoint /></NotificationProvider>);
        fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }));
        await waitFor(() => expect(updateCollectionPointData).toHaveBeenCalledWith(point.id, {
            name: point.name, capacityLitres: point.capacityLitres,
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
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        await waitFor(() => expect(createCollectionPoint).toHaveBeenCalledWith({
            name: 'New point', capacityLitres: 660, fillLevel: 0, userIds: [user.id],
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
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        await waitFor(() => expect(createCollectionPoint).toHaveBeenCalledWith({
            name: 'New point', capacityLitres: 660, fillLevel: 0, userIds: [],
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

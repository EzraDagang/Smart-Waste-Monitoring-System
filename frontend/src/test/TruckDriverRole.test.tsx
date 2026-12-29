// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AppRoutes from '../routes/AppRoutes';
import { ManageAccounts } from '../pages/ManageAccounts';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import * as configService from '../services/configService';

vi.mock('../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../context/NotificationContext', () => ({ useNotification: () => ({ showToast: vi.fn(), showModal: vi.fn() }) }));
vi.mock('../services/userService', () => ({ fetchAllAccounts: vi.fn().mockResolvedValue([]) }));
vi.mock('../services/configService', () => ({ getConfig: vi.fn(), updateConfig: vi.fn() }));
vi.mock('../config/supabaseClient', () => ({ supabase: { auth: {} } }));
vi.mock('../layouts/MainLayout', async () => {
    const { Outlet } = await import('react-router-dom');
    return { MainLayout: ({ headerTitle }: { headerTitle: string }) => <><h1>{headerTitle}</h1><Outlet /></> };
});
vi.mock('../pages/CollectionPointPickup', () => ({ default: () => <p>pickup page</p> }));
vi.mock('../pages/Dashboard', () => ({ default: () => <p>dashboard page</p> }));

afterEach(cleanup);

const renderHome = (permissions: string[]) => {
    vi.mocked(useAuth).mockReturnValue({
        user: { id: 'driver' } as never, role: 'truck_driver', permissions,
        isLoading: false, requiresPasswordChange: false,
    });
    render(<MemoryRouter><AppRoutes /></MemoryRouter>);
};

it('sends a driver from the root to the pickup page', async () => {
    renderHome([PERMISSIONS.COLLECTION_POINT_PICKUP]);
    expect(await screen.findByText('pickup page')).toBeTruthy();
    expect(screen.getByRole('heading').textContent).toBe('Collection Point Pickup');
});

it('shows the dashboard to a driver who has been granted it', () => {
    renderHome([PERMISSIONS.DASHBOARD, PERMISSIONS.COLLECTION_POINT_PICKUP]);
    expect(screen.getByText('dashboard page')).toBeTruthy();
});

it('offers Truck Driver when the saved config does not have it yet', async () => {
    vi.mocked(configService.getConfig).mockResolvedValue([{ name: 'PTJ', value: 'ptj', permissions: [] }]);
    vi.mocked(useAuth).mockReturnValue({
        user: { id: 'admin' } as never, role: 'super_admin', permissions: [PERMISSIONS.ACCOUNTS_AND_ROLES],
        isLoading: false, requiresPasswordChange: false,
    });
    render(<QueryClientProvider client={new QueryClient()}><ManageAccounts /></QueryClientProvider>);

    fireEvent.click(screen.getByRole('button', { name: '+ Create Account' }));
    expect(screen.getByRole('option', { name: 'Truck Driver' }).getAttribute('value')).toBe('truck_driver');
    fireEvent.click(screen.getByRole('button', { name: '✕' }));

    fireEvent.click(screen.getByRole('button', { name: 'Roles' }));
    const row = (await screen.findByRole('cell', { name: 'Truck Driver' })).closest('tr')!;
    const managePermissions = row.querySelector('button')!;
    await waitFor(() => expect(managePermissions.disabled).toBe(false));
    fireEvent.click(managePermissions);
    const checked = screen.getAllByRole('checkbox').filter(box => (box as HTMLInputElement).checked);
    expect(checked.map(box => box.parentElement!.textContent)).toEqual([PERMISSIONS.COLLECTION_POINT_PICKUP]);
});

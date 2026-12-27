// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ManageAccounts } from '../../pages/ManageAccounts';
import { NotificationProvider } from '../../context/NotificationContext';
import { ApiError, apiFetch } from '../../services/apiFetch';
import { deleteAccount } from '../../services/userService';
import { queryClient } from '../../utils/queryClient';

const auth = vi.hoisted(() => ({ user: { id: 'first' }, role: 'super_admin' }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../config/supabaseClient', () => ({ supabase: {} }));
vi.mock('../../services/apiFetch', async original => ({
    ...await original<typeof import('../../services/apiFetch')>(), apiFetch: vi.fn(),
}));

function mount() {
    return render(<QueryClientProvider client={queryClient}><NotificationProvider><ManageAccounts /></NotificationProvider></QueryClientProvider>);
}

afterEach(() => {
    cleanup();
    queryClient.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
});

it('displays UMZWC role labels for existing saved roles while using the original role values', async () => {
    vi.mocked(apiFetch).mockImplementation(async path => path === '/users/'
        ? [{ id: '1', email: 'admin@example.com', role: 'admin' }]
        : [
            { name: 'Super Admin', value: 'super_admin', permissions: [] },
            { name: 'Admin', value: 'admin', permissions: ['Dashboard'] },
        ]);
    mount();
    await screen.findByRole('cell', { name: 'UMZWC Admin' });
    fireEvent.click(screen.getByRole('button', { name: 'Manage Account' }));
    expect((screen.getByRole('option', { name: 'UMZWC Admin' }) as HTMLOptionElement).value).toBe('admin');
    expect((screen.getByRole('option', { name: 'UMZWC Super Admin' }) as HTMLOptionElement).value).toBe('super_admin');
    fireEvent.click(screen.getByRole('button', { name: '✕' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roles' }));
    const row = screen.getByRole('row', { name: 'UMZWC Admin Manage Permissions' });
    fireEvent.click(within(row).getByRole('button'));
    expect(screen.getByRole('heading', { name: 'UMZWC Admin Permissions' })).toBeTruthy();
    expect((within(screen.getByText('Dashboard').closest('li')!).getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
});

it('restores account filters and tab, reuses reads, and refreshes the list after account changes', async () => {
    const fetch = vi.mocked(apiFetch);
    let accounts = [{ id: '1', email: 'faculty@example.com', role: 'ptj' }];
    fetch.mockImplementation(async (path, options) => {
        if (options?.method === 'DELETE') { accounts = []; return null; }
        if (path === '/users/') return accounts;
        return [{ name: 'PTJ', value: 'ptj', permissions: [] }];
    });
    const first = mount();
    await screen.findByText('faculty@example.com');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'faculty' } });
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'PTJ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roles' }));
    first.unmount();

    const revisit = mount();
    expect(screen.getByRole('heading', { name: 'Role Configuration' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accounts' }));
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('faculty');
    expect(screen.getByRole('combobox').textContent).toContain('PTJ');
    expect(fetch).toHaveBeenCalledTimes(2);
    revisit.unmount();
    await deleteAccount('1');
    const updated = mount();
    await screen.findByText('No accounts match your filters.');
    expect(fetch.mock.calls.filter(([path]) => path === '/users/')).toHaveLength(2);
    updated.unmount();

    auth.user.id = 'second';
    mount();
    await screen.findByText('No accounts found.');
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
    expect(screen.getByRole('combobox').textContent).toContain('All roles');
    expect(fetch.mock.calls.filter(([path]) => path === '/users/')).toHaveLength(3);
});

it.each([
    ['Update Role', 'There must be at least 1 UMZWC Super Admin role in the system. Assign another account as UMZWC Super Admin before reassigning this account role.'],
    ['Delete Account', 'The system must have at least one UMZWC Super Admin. Assign the UMZWC Super Admin role to another account before deleting this account.'],
])('shows the server warning in a popup for %s', async (action, message) => {
    vi.mocked(apiFetch).mockImplementation(async (path, options) => {
        if (options?.method) throw new ApiError('LAST_SUPER_ADMIN', 409, message);
        return path === '/users/' ? [{ id: '1', email: 'only@example.com', role: 'super_admin' }] : [];
    });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Manage Account' }));
    if (action === 'Update Role') {
        const option = screen.getByRole('option', { name: 'UMZWC Admin' });
        fireEvent.change(option.closest('select')!, { target: { value: 'admin' } });
    }
    fireEvent.click(screen.getByRole('button', { name: action }));
    if (action === 'Delete Account') {
        const confirmation = screen.getByRole('heading', { name: 'Confirm Delete' }).parentElement!;
        fireEvent.click(within(confirmation).getByRole('button', { name: action }));
    }
    const popup = (await screen.findByRole('heading', { name: 'UMZWC Super Admin required' })).parentElement!;
    expect(within(popup).getByText(message)).toBeTruthy();
    fireEvent.click(within(popup).getByRole('button', { name: 'Close' }));
    expect(screen.queryByText(message)).toBeNull();
});

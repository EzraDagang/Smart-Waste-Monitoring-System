// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
    expect(screen.getByRole('checkbox', { name: 'AI Assistant' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Data Submission' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Submission Review' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Collection Points' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Collection' })).toBeNull();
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

it('enables account updates only while the email or role differs from the original', async () => {
    vi.mocked(apiFetch).mockImplementation(async path => path === '/users/'
        ? [{ id: '1', email: 'faculty@example.com', role: 'ptj' }]
        : []);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Manage Account' }));
    const update = screen.getByRole('button', { name: 'Update Role' }) as HTMLButtonElement;
    const email = screen.getByDisplayValue('faculty@example.com');
    const role = screen.getByRole('option', { name: 'UMZWC Admin' }).closest('select')!;

    expect(update.disabled).toBe(true);
    fireEvent.change(email, { target: { value: 'new@example.com' } });
    expect(update.disabled).toBe(false);
    fireEvent.change(role, { target: { value: 'admin' } });
    fireEvent.change(email, { target: { value: 'faculty@example.com' } });
    expect(update.disabled).toBe(false);
    fireEvent.change(role, { target: { value: 'ptj' } });
    expect(update.disabled).toBe(true);
});

it('prompts before discarding or saving edits when closing Manage Account', async () => {
    const fetch = vi.mocked(apiFetch);
    let account = { id: '1', email: 'faculty@example.com', role: 'ptj' };
    fetch.mockImplementation(async (path, options) => {
        if (options?.method === 'PUT') {
            account = { ...account, ...JSON.parse(options.body as string) };
            return account;
        }
        return path === '/users/' ? [account] : [];
    });
    mount();
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Manage Account' }));
    const close = () => fireEvent.click(screen.getByRole('button', { name: '✕' }));
    await screen.findByText(account.email);
    open();
    close();
    expect(screen.queryByRole('dialog')).toBeNull();
    open();
    fireEvent.change(screen.getByDisplayValue(account.email), { target: { value: 'new@example.com' } });
    close();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel & Return' }));
    expect(screen.getByDisplayValue('new@example.com')).toBeTruthy();
    close();
    fireEvent.click(screen.getByRole('button', { name: 'Leave Without Saving' }));
    expect(screen.queryByRole('heading', { name: 'Manage Account' })).toBeNull();
    expect(fetch.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(false);
    open();
    fireEvent.change(screen.getByDisplayValue(account.email), { target: { value: 'invalid' } });
    close();
    fireEvent.click(screen.getByRole('button', { name: 'Save & Leave' }));
    expect(screen.getByRole('heading', { name: 'Manage Account' })).toBeTruthy();
    expect(fetch.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(false);
    fireEvent.change(screen.getByDisplayValue('invalid'), { target: { value: 'new@example.com' } });
    close();
    fireEvent.click(screen.getByRole('button', { name: 'Save & Leave' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Manage Account' })).toBeNull());
    expect(fetch).toHaveBeenCalledWith('/users/1', expect.objectContaining({
        method: 'PUT', body: JSON.stringify({ email: 'new@example.com', role: 'ptj' })
    }));
    expect(await screen.findByText('new@example.com')).toBeTruthy();
});

it.each([
    ['Update Role', 'Updating...', 'Delete Account'],
    ['Delete Account', 'Deleting...', 'Update Role'],
])('shows the loading label only on %s', async (action, pendingLabel, otherLabel) => {
    let finishRequest!: () => void;
    const request = new Promise<void>(resolve => { finishRequest = resolve; });
    vi.mocked(apiFetch).mockImplementation(async (path, options) => {
        if (options?.method) return request;
        return path === '/users/' ? [{ id: '1', email: 'faculty@example.com', role: 'ptj' }] : [];
    });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Manage Account' }));
    fireEvent.change(screen.getByDisplayValue('faculty@example.com'), { target: { value: 'new@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: action }));
    if (action === 'Delete Account') {
        const confirmation = screen.getByRole('heading', { name: 'Confirm Delete' }).parentElement!;
        fireEvent.click(within(confirmation).getByRole('button', { name: action }));
    }
    expect((screen.getByRole('button', { name: pendingLabel }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: otherLabel }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { finishRequest(); });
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

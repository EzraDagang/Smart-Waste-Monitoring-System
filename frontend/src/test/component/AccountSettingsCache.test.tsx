// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ManageAccounts } from '../../pages/ManageAccounts';
import { apiFetch } from '../../services/apiFetch';
import { deleteAccount } from '../../services/userService';
import { queryClient } from '../../utils/queryClient';

const auth = vi.hoisted(() => ({ user: { id: 'first' }, role: 'super_admin' }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../context/NotificationContext', () => ({ useNotification: () => ({}) }));
vi.mock('../../config/supabaseClient', () => ({ supabase: {} }));
vi.mock('../../services/apiFetch', async original => ({
    ...await original<typeof import('../../services/apiFetch')>(), apiFetch: vi.fn(),
}));

function mount() {
    return render(<QueryClientProvider client={queryClient}><ManageAccounts /></QueryClientProvider>);
}

afterEach(() => {
    cleanup();
    queryClient.clear();
    sessionStorage.clear();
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

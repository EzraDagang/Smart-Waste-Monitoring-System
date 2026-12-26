// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Dashboard from '../../pages/Dashboard';
import { apiFetch } from '../../services/apiFetch';
import { updateData } from '../../services/dataManagementService';
import { deleteAccount } from '../../services/userService';
import { queryClient } from '../../utils/queryClient';

const auth = vi.hoisted(() => ({ user: { id: 'first' }, role: 'admin' }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../context/NotificationContext', () => ({ useNotification: () => ({}) }));
vi.mock('../../services/apiFetch', () => ({ apiFetch: vi.fn() }));

function mount() {
    return render(<QueryClientProvider client={queryClient}><Dashboard /></QueryClientProvider>);
}

afterEach(() => {
    cleanup();
    queryClient.clear();
    sessionStorage.clear();
    vi.unstubAllGlobals();
});

it('reuses dashboard reads across visits and years, refreshes after writes and isolates users', async () => {
    const fetch = vi.mocked(apiFetch);
    fetch.mockImplementation(async (path, options) => {
        if (options?.method) return {};
        if (path === '/users/ptj-count') return { count: 17 };
        if (path === '/data-management/') return { data: [] };
        return {
            months: [{ month: 'January', textileWaste: 2.5, greenWaste: 5, recyclables: 0, foodWasteOpenAir: 0, foodWasteAnaerobic: 0 }],
            categoryTotals: { textileWaste: 2.5, greenWaste: 5 },
            breakdowns: { diversion: { monthlyTotals: [7.5], grandTotal: 7.5 } },
        };
    });
    const reads = (prefix: string) => fetch.mock.calls.filter(([path, options]) =>
        !options?.method && path.startsWith(prefix)).length;

    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    const first = mount();
    await screen.findByText('17');
    const year = new Date().getFullYear().toString();
    const otherYear = year === '2020' ? '2021' : '2020';
    fireEvent.change(screen.getByLabelText('Year:'), { target: { value: otherYear } });
    await screen.findByText('Month (' + otherYear + ')');
    const totals = screen.getByRole('region', { name: 'Yearly category totals for ' + otherYear });
    expect(within(totals).getByText('5.00').textContent).toBe('5.00 kg');
    fireEvent.change(screen.getByLabelText('Category:'), { target: { value: 'textileWaste' } });
    expect(within(totals).getByText('2.50').textContent).toBe('2.50 kg');
    expect(within(totals).queryByText(/Green Waste/)).toBeNull();
    expect(screen.getByRole('columnheader', { name: /Textile Waste/ })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: /Green Waste/ })).toBeNull();
    expect(screen.getByRole('row', { name: 'January 2.50 2.50' })).toBeTruthy();
    expect(screen.getByRole('row', { name: 'TOTAL 2.50 2.50' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Graph' }));
    first.unmount();

    const revisit = mount();
    expect((screen.getByLabelText('Year:') as HTMLSelectElement).value).toBe(otherYear);
    expect(screen.getByRole('button', { name: 'Export' })).toBeTruthy();
    expect(screen.getByRole('option', { name: /Textile/i, selected: true })).toBeTruthy();
    expect(reads('/data-management/summary')).toBe(2);
    expect(reads('/users/ptj-count')).toBe(1);
    revisit.unmount();
    await updateData('row', {});
    const afterEdit = mount();
    await screen.findByText('17');
    expect(reads('/data-management/summary')).toBe(3);
    expect(reads('/users/ptj-count')).toBe(1);
    afterEdit.unmount();

    await deleteAccount('removed');
    const afterDelete = mount();
    await screen.findByText('17');
    expect(reads('/users/ptj-count')).toBe(2);
    afterDelete.unmount();
    auth.user.id = 'second';
    mount();
    await screen.findByText('17');
    expect(screen.getByText('Month (' + year + ')')).toBeTruthy();
    expect(reads('/users/ptj-count')).toBe(3);
    expect(reads('/data-management/summary')).toBe(4);
});

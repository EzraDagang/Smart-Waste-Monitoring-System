// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import PublicTransparency from '../../pages/PublicTransparency';
import { getConfig, updateConfig } from '../../services/configService';

const auth = vi.hoisted(() => ({ user: { id: 'first' }, role: 'admin' }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../context/NotificationContext', () => ({ useNotification: () => ({ showToast: vi.fn(), showModal: vi.fn() }) }));
vi.mock('../../config/supabaseClient', () => ({ supabase: {} }));
vi.mock('../../services/configService', () => ({ getConfig: vi.fn(), updateConfig: vi.fn() }));

function mount(client = new QueryClient()) {
    const router = createMemoryRouter([
        { path: '/', element: <div className="layout-page"><Link to="/away">Leave</Link><PublicTransparency /></div> },
        { path: '/away', element: <Link to="/">Return</Link> },
    ]);
    return render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
}

afterEach(() => { cleanup(); sessionStorage.clear(); });

it('restores scroll and drafts, honors save and discard, and reuses only the current user’s cache', async () => {
    vi.mocked(getConfig).mockResolvedValue({
        is_published: false, enabled_tabs: ['recycled', 'diversion'], enabled_subtabs: ['table', 'graph'],
        enabled_categories: { diversion: ['textileWaste'] }, year_range: { start: '2020', end: '2026' },
    });
    const client = new QueryClient();
    const first = mount(client);
    const publish = await screen.findByLabelText<HTMLInputElement>('Publish Dashboard');
    const scroller = first.container.querySelector('.layout-page')!;
    scroller.scrollTop = 120;
    fireEvent.scroll(scroller);
    fireEvent.click(publish);
    first.unmount();

    const second = mount();
    expect((await screen.findByLabelText<HTMLInputElement>('Publish Dashboard')).checked).toBe(true);
    expect(second.container.querySelector('.layout-page')!.scrollTop).toBe(120);
    fireEvent.click(screen.getByText('Leave'));
    fireEvent.click(screen.getByText('Cancel & Return'));
    fireEvent.click(screen.getByText('Leave'));
    fireEvent.click(screen.getByText('Leave Without Saving'));
    fireEvent.click(await screen.findByText('Return'));
    expect((await screen.findByLabelText<HTMLInputElement>('Publish Dashboard')).checked).toBe(false);
    expect(updateConfig).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Publish Dashboard'));
    fireEvent.click(screen.getByText('Leave'));
    fireEvent.click(screen.getByText('Save & Leave'));
    fireEvent.click(await screen.findByText('Return'));
    expect((await screen.findByLabelText<HTMLInputElement>('Publish Dashboard')).checked).toBe(true);
    expect((screen.getByText('Save Configuration') as HTMLButtonElement).disabled).toBe(true);
    expect(getConfig).toHaveBeenCalledTimes(2);
    second.unmount();

    auth.user.id = 'second';
    const other = mount(client);
    expect((await screen.findByLabelText<HTMLInputElement>('Publish Dashboard')).checked).toBe(false);
    expect(other.container.querySelector('.layout-page')!.scrollTop).toBe(0);
    expect(getConfig).toHaveBeenCalledTimes(3);
});

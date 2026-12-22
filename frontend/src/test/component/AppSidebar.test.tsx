// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { Sidebar } from '../../components/AppSidebar';
import { AVAILABLE_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS, PERMISSIONS } from '../../constants/permissions';
import { useAuth } from '../../context/AuthContext';

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../config/supabaseClient', () => ({ supabase: { auth: { signOut: vi.fn() } } }));

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

it.each(['admin', 'super_admin'])('shows the Reports link for %s in both sidebar layouts', role => {
    vi.mocked(useAuth).mockReturnValue({
        user: null, role, permissions: DEFAULT_ROLE_PERMISSIONS[role],
        isLoading: false, requiresPasswordChange: false,
    });
    render(<MemoryRouter initialEntries={['/reports']}><Sidebar /></MemoryRouter>);
    expect(AVAILABLE_PERMISSIONS).toContain(PERMISSIONS.REPORTS);
    expect(screen.getByRole('link', { name: 'Reports' }).getAttribute('href')).toBe('/reports');
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(screen.getByRole('link', { name: 'Reports' }).getAttribute('aria-current')).toBe('page');
});

it('hides Reports for a role without its permission', () => {
    vi.mocked(useAuth).mockReturnValue({
        user: null, role: 'ptj', permissions: DEFAULT_ROLE_PERMISSIONS.ptj,
        isLoading: false, requiresPasswordChange: false,
    });
    render(<MemoryRouter><Sidebar /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: 'Reports' })).toBeNull();
});

it('hides the assistant for staff without dashboard access', () => {
    vi.mocked(useAuth).mockReturnValue({
        user: null, role: 'admin', permissions: [], isLoading: false, requiresPasswordChange: false,
    });
    render(<MemoryRouter><Sidebar /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: 'AI Assistant' })).toBeNull();
});

it.each(['admin', 'super_admin', 'ptj', 'truck_driver'])('gates assistant navigation for %s with dashboard access', role => {
    vi.mocked(useAuth).mockReturnValue({
        user: null, role, permissions: [PERMISSIONS.DASHBOARD], isLoading: false, requiresPasswordChange: false,
    });
    render(<MemoryRouter initialEntries={['/assistant']}><Sidebar /></MemoryRouter>);
    const link = screen.queryByRole('link', { name: 'AI Assistant' });
    if (role === 'admin' || role === 'super_admin') {
        expect(link?.getAttribute('href')).toBe('/assistant');
        expect(link?.getAttribute('aria-current')).toBe('page');
    } else expect(link).toBeNull();
});

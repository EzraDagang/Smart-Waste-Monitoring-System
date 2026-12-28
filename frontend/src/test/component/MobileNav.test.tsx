// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { Sidebar } from '../../components/AppSidebar';
import { DEFAULT_ROLE_PERMISSIONS } from '../../constants/permissions';
import { useAuth } from '../../context/AuthContext';

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../config/supabaseClient', () => ({ supabase: { auth: { signOut: vi.fn() } } }));

beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const renderAs = (role: string) => {
    vi.mocked(useAuth).mockReturnValue({
        user: null, role, permissions: DEFAULT_ROLE_PERMISSIONS[role],
        isLoading: false, requiresPasswordChange: false,
    });
    render(<MemoryRouter><Sidebar /></MemoryRouter>);
};

it('shows a truck driver only Pickup, with Logout under More', () => {
    renderAs('truck_driver');
    expect(screen.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/collection/pickup']);
    expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('button', { name: 'Logout' })).toBeTruthy();
});

it('puts extra links in the More sheet and closes it on Escape or navigation', () => {
    renderAs('super_admin');
    const more = screen.getByRole('button', { name: 'More' });
    expect(screen.getAllByRole('link')).toHaveLength(4);

    fireEvent.click(more);
    expect(screen.getByRole('link', { name: 'Audit Logs' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('link', { name: 'Audit Logs' })).toBeNull();

    fireEvent.click(more);
    fireEvent.click(screen.getByRole('link', { name: 'Audit Logs' }));
    expect(more.getAttribute('aria-expanded')).toBe('false');
});

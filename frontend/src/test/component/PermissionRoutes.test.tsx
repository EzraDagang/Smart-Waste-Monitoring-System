// @vitest-environment jsdom
import type { User } from '@supabase/supabase-js';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { PERMISSIONS } from '../../constants/permissions';
import { useAuth } from '../../context/AuthContext';
import AppRoutes from '../../routes/AppRoutes';

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../config/supabaseClient', () => ({ supabase: {} }));
vi.mock('../../pages/Dashboard', () => ({ default: () => <p>Dashboard content</p> }));
vi.mock('../../pages/DataSubmission', () => ({ DataSubmission: () => <p>Submission content</p> }));
vi.mock('../../pages/Reports', () => ({ default: () => <p>Reports content</p> }));

afterEach(cleanup);

function openPage(role: string, permissions: string[], path = '/') {
    vi.mocked(useAuth).mockReturnValue({
        user: { id: 'test-user' } as User, role, permissions,
        isLoading: false, requiresPasswordChange: false,
    });
    render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>);
}

it('opens Dashboard from the PTJ sidebar when granted', async () => {
    openPage('ptj', [PERMISSIONS.DATA_SUBMISSION, PERMISSIONS.DASHBOARD], '/submit');
    fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
    expect(await screen.findByText('Dashboard content')).toBeTruthy();
});

it.each([
    ['ptj', [PERMISSIONS.DATA_SUBMISSION], 'Submission content'],
    ['custom', [PERMISSIONS.REPORTS], 'Reports content'],
    ['custom', [], 'You do not have permission to view this page.'],
] as const)('resolves the landing page for %s with %j', async (role, permissions, content) => {
    openPage(role, [...permissions]);
    expect(await screen.findByText(content)).toBeTruthy();
});

it('denies direct access to a page outside the configured permissions', async () => {
    openPage('ptj', [PERMISSIONS.DASHBOARD], '/reports');
    expect(await screen.findByText('You do not have permission to view this page.')).toBeTruthy();
});

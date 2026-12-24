// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Reports from '../../pages/Reports';
import { queryClient } from '../../utils/queryClient';
import { reportServices } from '../../services/reportService';

const auth = vi.hoisted(() => ({ user: { id: 'first' }, role: 'admin' }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../services/reportService', () => ({
    reportServices: {
        listReportTemplates: vi.fn(), listReportYears: vi.fn(), getReportTemplate: vi.fn(),
        uploadReportTemplate: vi.fn(), generateReportDocument: vi.fn(), downloadReportTemplate: vi.fn(),
    },
}));

function mount() {
    return render(<QueryClientProvider client={queryClient}><Reports /></QueryClientProvider>);
}

afterEach(() => {
    cleanup();
    queryClient.clear();
    sessionStorage.clear();
});

it('reuses report metadata and restores view choices for the same user only', async () => {
    const template = { id: 'v1', name: 'Annual Report', originalFilename: 'annual.docx', graphs: [] };
    vi.mocked(reportServices.listReportTemplates).mockResolvedValue([template]);
    vi.mocked(reportServices.listReportYears).mockResolvedValue([2024, 2025]);
    vi.mocked(reportServices.getReportTemplate).mockResolvedValue(template);

    const first = mount();
    await screen.findByRole('option', { name: '2024' });
    fireEvent.change(screen.getByLabelText('Reporting year'), { target: { value: '2024' } });
    fireEvent.click(screen.getByRole('tab', { name: /Download\/Update/ }));
    const details = screen.getByText('Graphs', { selector: 'summary' }).parentElement as HTMLDetailsElement;
    fireEvent.click(details.querySelector('summary')!);
    await waitFor(() => expect(sessionStorage.getItem('reports.view.first.sections')).toContain('"graphs":true'));
    first.unmount();

    const revisit = mount();
    expect(screen.getByRole('tab', { selected: true }).textContent).toContain('Download/Update');
    expect((screen.getByText('Graphs', { selector: 'summary' }).parentElement as HTMLDetailsElement).open).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: 'Generate Annual Report' }));
    expect((screen.getByLabelText('Reporting year') as HTMLSelectElement).value).toBe('2024');
    await waitFor(() => expect((screen.getByRole('button', { name: /Generate and download/ }) as HTMLButtonElement).disabled).toBe(false));
    expect(reportServices.listReportYears).toHaveBeenCalledTimes(1);
    expect(reportServices.listReportTemplates).toHaveBeenCalledTimes(1);
    expect(reportServices.getReportTemplate).toHaveBeenCalledTimes(1);
    revisit.unmount();

    auth.user.id = 'second';
    mount();
    await screen.findByRole('option', { name: '2024' });
    expect((screen.getByLabelText('Reporting year') as HTMLSelectElement).value).toBe('');
    await waitFor(() => expect(reportServices.getReportTemplate).toHaveBeenCalledTimes(2));
    expect(reportServices.generateReportDocument).not.toHaveBeenCalled();
    expect(reportServices.downloadReportTemplate).not.toHaveBeenCalled();
});

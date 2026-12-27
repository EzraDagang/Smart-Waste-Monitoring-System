// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { DataSubmission } from '../pages/DataSubmission';
import { saveAs } from 'file-saver';
import { submitData } from '../services/submissionService';

const config = [
    { key: 'collection_point_id', label: 'Point', isInForm: true },
    { key: 'mass', label: 'Mass', type: 'numeric', formattedType: 'number', isInForm: true },
];
vi.mock('../hooks/useColumnConfig', () => ({ useColumnConfig: () => ({ data: config }) }));
vi.mock('../hooks/useCollectionPoint', () => ({ useCollectionPoints: () => ({
    allPoints: [{ id: '27', label: 'Main Gate', name: 'North', isActive: true }],
}) }));
vi.mock('../services/submissionService', () => ({ submitData: vi.fn(), getAllSubmissions: async () => [] }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { email: 'staff@example.org' } }) }));
vi.mock('../context/NotificationContext', () => ({ useNotification: () => ({ showToast: vi.fn() }) }));
vi.mock('file-saver', () => ({ saveAs: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); config[1].isInForm = true; });

function download() {
    fireEvent.click(screen.getByText('Download CSV Template'));
    const [blob, name] = vi.mocked(saveAs).mock.lastCall!;
    expect(name).toBe('waste_submission_template.csv');
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsText(blob as Blob);
    });
}

function upload(csv: string) {
    const file = new File([csv], 'entries.csv');
    Object.defineProperty(file, 'text', { value: async () => csv });
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    fireEvent.click(screen.getByText('Upload entries.csv'));
}

it('downloads the configured template and submits the copied sample with the manual dropdown ID', async () => {
    render(<MemoryRouter><DataSubmission /></MemoryRouter>);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '27' } });
    fireEvent.click(screen.getByText('Submit'));
    expect(submitData).toHaveBeenCalledWith(expect.objectContaining({ collection_point_id: '27', data_resource: 'Form Submission' }), 'staff@example.org');
    fireEvent.click(screen.getByText('Upload CSV'));
    const csv = await download();
    upload(csv);
    await screen.findByText(/Enter at least one row/);
    expect(submitData).toHaveBeenCalledTimes(1);
    upload(csv.replace(',,,Main Gate,12.50', 'Main Gate,12.50,,Main Gate,12.50'));
    await waitFor(() => expect(submitData).toHaveBeenCalledWith([{
        collection_point_id: '27', mass: 12.5, batch_id: expect.stringMatching(/^BATCH-/), data_resource: 'Batch Upload',
    }], 'staff@example.org'));
});

it('flags stale headers and omits a newly disabled custom field on download and submission', async () => {
    const page = render(<MemoryRouter><DataSubmission /></MemoryRouter>);
    fireEvent.click(screen.getByText('Upload CSV'));
    const stale = await download();
    config[1].isInForm = false;
    page.rerender(<MemoryRouter><DataSubmission /></MemoryRouter>);
    upload(stale);
    await screen.findByText(/Unknown header "Mass".*Download the current template/);
    expect(submitData).not.toHaveBeenCalled();
    const current = await download();
    expect(current).not.toContain('Mass');
    upload(current + 'Main Gate\r\n');
    await waitFor(() => expect(submitData).toHaveBeenCalledWith([{
        collection_point_id: '27', data_resource: 'Batch Upload', batch_id: expect.any(String),
    }], 'staff@example.org'));
});

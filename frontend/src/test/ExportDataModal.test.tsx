// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Workbook } from 'exceljs';
import { saveAs } from 'file-saver';
import { afterEach, expect, it, vi } from 'vitest';
import ExportDataModal from '../components/dataManagement/ExportDataModal';
import { NotificationProvider } from '../context/NotificationContext';
import { getAllData } from '../services/dataManagementService';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));
vi.mock('../services/dataManagementService', () => ({ getAllData: vi.fn() }));

afterEach(cleanup);

it('exports the selected columns and all pages with the same filters', async () => {
    const filters = [{ field: 'weight', operator: 'gt', value: '0' }];
    const firstPage = Array.from({ length: 100 }, () => ({ weight: '1.5', notes: 'Omit this' }));
    vi.mocked(getAllData)
        .mockResolvedValueOnce({ data: firstPage, total: 101 })
        .mockResolvedValueOnce({ data: [{ weight: '2.5' }], total: 101 });
    render(
        <NotificationProvider>
            <ExportDataModal
                columns={[
                    { key: 'weight', label: 'Weight', unit: 'kg', formattedType: 'number' },
                    { key: 'notes', label: 'Notes' },
                ]}
                filters={filters}
                collectionPoints={[]}
                onClose={vi.fn()}
            />
        </NotificationProvider>
    );

    fireEvent.click(screen.getByRole('checkbox', { name: 'Notes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download Excel' }));
    await waitFor(() => expect(saveAs).toHaveBeenCalledTimes(1));
    expect(getAllData).toHaveBeenNthCalledWith(1, 1, 100, filters);
    expect(getAllData).toHaveBeenNthCalledWith(2, 2, 100, filters);

    const [download, filename] = vi.mocked(saveAs).mock.calls[0];
    expect(filename).toMatch(/\.xlsx$/);
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(download as Blob);
    });
    const workbook = new Workbook();
    await workbook.xlsx.load(bytes);
    const sheet = workbook.getWorksheet('Waste Data');
    expect(sheet?.columnCount).toBe(1);
    expect(sheet?.rowCount).toBe(102);
    expect(sheet?.getCell('A1').value).toBe('Weight (kg)');
    expect(sheet?.getCell('A102').value).toBe(2.5);
});

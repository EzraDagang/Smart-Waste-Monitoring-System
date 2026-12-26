import { useState } from 'react';
import { saveAs } from 'file-saver';
import FormModal from '../form/FormModal';
import { getAllData } from '../../services/dataManagementService';
import type { CollectionPoint } from '../../services/collectionService';
import type { FieldConfig } from '../../types/FieldConfig';
import type { Filter } from '../../types/Filter';

const PAGE_SIZE = 100;
const MAX_DATA_ROWS = 1_048_575; // Excel reserves one row for the headers.
const EXCEL_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

type ExportDataModalProps = {
    columns: FieldConfig[];
    filters: Filter[];
    collectionPoints: CollectionPoint[];
    onClose: () => void;
};

function excelValue(value: unknown, column: FieldConfig, pointNames: Map<string, string>) {
    if (value == null || value === '') return null;
    if (column.key === 'collection_point_id') return pointNames.get(String(value)) ?? String(value);
    if (column.formattedType === 'number') {
        const number = Number(value);
        if (Number.isFinite(number)) return number;
    }
    if (column.formattedType === 'date' || column.key === 'created_at' || column.key === 'updated_at') {
        const date = new Date(String(value));
        if (!Number.isNaN(date.getTime())) return date;
    }
    return typeof value === 'number' || typeof value === 'boolean' ? value : String(value);
}

const columnLabel = (column: FieldConfig) => column.unit ? `${column.label} (${column.unit})` : column.label;

export default function ExportDataModal({ columns, filters, collectionPoints, onClose }: ExportDataModalProps) {
    const [selectedKeys, setSelectedKeys] = useState(() => new Set(columns.map(column => column.key)));
    const [progress, setProgress] = useState('');
    const [error, setError] = useState('');
    const selectedColumns = columns.filter(column => selectedKeys.has(column.key));

    const exportData = async () => {
        if (progress) return false;
        if (!selectedColumns.length) {
            setError('Choose at least one column to export.');
            return false;
        }

        setError('');
        setProgress('Fetching matching records…');
        const exportFilters = filters.map(filter => ({ ...filter }));
        const pointNames = new Map(collectionPoints.map(point => [point.id, point.name]));
        try {
            let result = await getAllData(1, PAGE_SIZE, exportFilters);
            if (result.data.length === 0) {
                setError('No records match the current filters.');
                return false;
            }
            const total = result.total;
            if (total > MAX_DATA_ROWS) {
                throw new Error('Too many records for one Excel sheet. Narrow the filters and try again.');
            }

            const { Workbook } = await import('exceljs');
            const workbook = new Workbook();
            const sheet = workbook.addWorksheet('Waste Data');
            sheet.columns = selectedColumns.map(column => ({
                header: columnLabel(column),
                width: Math.min(45, Math.max(14, columnLabel(column).length + 2)),
                style: column.key === 'created_at' || column.key === 'updated_at'
                    ? { numFmt: 'yyyy-mm-dd hh:mm:ss' }
                    : column.formattedType === 'date' ? { numFmt: 'yyyy-mm-dd' } : undefined,
            }));
            sheet.getRow(1).font = { bold: true };

            let exported = 0;
            for (let page = 1; exported < total; page++) {
                if (result.total !== total || result.data.length !== Math.min(PAGE_SIZE, total - exported)) {
                    throw new Error('The matching records changed during export. Please try again.');
                }
                for (const row of result.data as Record<string, unknown>[]) {
                    exported++;
                    sheet.addRow(selectedColumns.map(column =>
                        column.key === 'index' ? exported : excelValue(row[column.key], column, pointNames)
                    ));
                }
                if (exported < total) {
                    setProgress(`Fetched ${exported.toLocaleString()} of ${total.toLocaleString()} matching records…`);
                    result = await getAllData(page + 1, PAGE_SIZE, exportFilters);
                }
            }

            setProgress('Preparing the Excel file…');
            const buffer = await workbook.xlsx.writeBuffer();
            const date = new Date().toISOString().slice(0, 10);
            saveAs(new Blob([buffer], { type: EXCEL_MIME_TYPE }), `waste-data-${date}.xlsx`);
            onClose();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Failed to export waste data. Please try again.');
            return false;
        } finally {
            setProgress('');
        }
    };

    return (
        <FormModal
            title="Export to Excel"
            busy={Boolean(progress)}
            onSubmit={exportData}
            onCancel={onClose}
            submitLabel="Download"
            submitActionName="Download filtered waste data"
            showSuccess={false}
        >
            <p>Choose columns to include. All records matching the current filters will be exported.</p>
            <fieldset disabled={Boolean(progress)} style={{ border: 0, margin: 0, padding: 0 }}>
                <legend style={{ fontWeight: 700 }}>Columns</legend>
                <label style={{ display: 'block', marginBottom: '0.5rem' }}>
                    <input
                        type="checkbox"
                        checked={selectedColumns.length === columns.length}
                        onChange={event => setSelectedKeys(new Set(event.target.checked ? columns.map(column => column.key) : []))}
                    />
                    Select all
                </label>
                <div style={{
                    maxHeight: 'min(16rem, 35dvh)',
                    overflowY: 'auto',
                    overscrollBehaviorY: 'contain',
                    scrollbarGutter: 'stable',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    columnGap: '1.5rem',
                    background: 'linear-gradient(var(--border), var(--border)) center / 1px 100% no-repeat',
                }}>
                    {columns.map((column, index) => (
                        <label key={column.key} style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '0.375rem',
                            padding: '0.375rem 0',
                            borderTop: index >= 2 ? '1px solid var(--border)' : undefined,
                        }}>
                            <input
                                type="checkbox"
                                checked={selectedKeys.has(column.key)}
                                onChange={event => {
                                    const checked = event.target.checked;
                                    setSelectedKeys(previous => {
                                        const next = new Set(previous);
                                        if (checked) next.add(column.key);
                                        else next.delete(column.key);
                                        return next;
                                    });
                                }}
                            />
                            {columnLabel(column)}
                        </label>
                    ))}
                </div>
            </fieldset>
            {progress && <p role="status">{progress}</p>}
            {error && <p role="alert">{error}</p>}
        </FormModal>
    );
}

import { useEffect, useState, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getAllSubmissions, submitData } from '../services/submissionService.ts';
import { toggleFormConfig } from '../services/configService.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useNotification } from '../context/NotificationContext';
import { type FieldConfig } from "../types/FieldConfig.ts";
import { useColumnConfig } from "../hooks/useColumnConfig.ts";
import { useSessionStorageState } from '../hooks/useSessionStorageState';
import FilterDropdown from '../components/filter/FilterDropdown.tsx';
import FilterFieldDropdown from '../components/filter/FilterFieldDropdown.tsx';
import FilterOperatorDropdown from '../components/filter/FilterOperatorDropdown.tsx';
import FilterValueInput from '../components/filter/FilterValueInput.tsx';
import FilterRemoveButton from '../components/filter/FilterRemoveButton.tsx';
import { useCollectionPoints } from '../hooks/useCollectionPoint.ts';
import { CollectionPointUtil } from '../utils/collectionPointsUtil.ts';
import { uploadCsvChunks } from '../utils/uploadCsvChunks';
import { saveAs } from 'file-saver';
import { getSubmissionCsvFields } from '../utils/submissionCsvFields';
import { createCsvCollectionPointLookup } from '../utils/csvCollectionPoints';
import { generateSubmissionCsvTemplate } from '../utils/submissionCsvTemplate';
import { parseSubmissionCsv } from '../utils/parseSubmissionCsv';
import { validateSubmissionCsv } from '../utils/validateSubmissionCsv';

const FILTERS_STORAGE_KEY = 'dataSubmission.filters';
type SubmissionFilter = { field: string; operator: string; value: string };

export const DataSubmission = () => {
    type FormFieldValue = string | number | boolean;
    type Tabs = 'submit' | 'upload' | 'history' | 'config';
    const { user, role } = useAuth();
    const canConfigureForm = role === 'super_admin';
    const { showToast, showModal } = useNotification();
    const location = useLocation();
    const [selectedTab, setActiveTab] = useState<Tabs>('submit');
    const activeTab = selectedTab === 'config' && !canConfigureForm ? 'submit' : selectedTab;
    const [history, setHistory] = useState<any[]>([]);
    const { data: config = [], isLoading: configLoading, syncColumnConfig } = useColumnConfig();
    const [isUpdatingConfig, setIsUpdatingConfig] = useState(false);
    const collectionPoints = useCollectionPoints();
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [uploadProgress, setUploadProgress] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [validationErrors, setValidationErrors] = useState<{ row: string; message: string }[]>([]);
    const [formData, setFormData] = useState<Record<string, FormFieldValue>>({});

    // Filter state for Previous Submissions
    const [filters, setFilters] = useSessionStorageState<SubmissionFilter[]>(FILTERS_STORAGE_KEY, []);

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const tab = params.get('tab');
        if (tab === 'submit' || tab === 'upload' || tab === 'history') {
            setActiveTab(tab);
        } else if (tab === 'config') {
            setActiveTab(canConfigureForm ? 'config' : 'submit');
        }
    }, [location.search, canConfigureForm]);

    const toggleField = async (columnKey: string) => {
        if (!canConfigureForm || isUpdatingConfig) return;
        setIsUpdatingConfig(true);
        try {
            await toggleFormConfig(columnKey);
            await syncColumnConfig();
            showToast('Configuration updated successfully!');
        } catch (error) {
            console.error('Error updating config:', error);
            showModal({
                title: 'Update Failed',
                message: 'Failed to update configuration. Please try again.',
                type: 'error'
            });
        } finally {
            setIsUpdatingConfig(false);
        }
    };

    const resetFormData = (columnConfig: FieldConfig[]) => {
        const formData = columnConfig.filter(c => c.isInForm).reduce<Record<string, FormFieldValue>>((form, c) => {
            const key = c.key;

            if (key === 'collection_point_id') form[key] = '';
            else if (c.type === "numeric" || c.type === "integer") form[key] = 0;
            else if (c.type === "text") form[key] = "";
            else if (c.type === "boolean") form[key] = false;
            else if (c.type === "date") form[key] = new Date().toISOString().split('T')[0];
            else form[key] = '';

            return form;
        }, {});
        setFormData(formData);
    };

    useEffect(() => {
        let isMounted = true;

        async function loadFieldConfigAndResetFormData() {
            try {
                const filteredColumnConfig = config.filter(d => d.isInForm);
                if (isMounted) {
                    resetFormData(filteredColumnConfig);
                }
            } catch (error) {
                console.error("failed to fetch column config: ", error);
            }
        }

        loadFieldConfigAndResetFormData();

        return () => { isMounted = false; };
    }, []);

    // Fetch history records whenever activeTab is 'history', user exists, or filters change
    const fetchHistory = useCallback(async () => {
        if (activeTab === 'history') {
            try {
                // Pass submittedBy and filters without pagination
                const response = await getAllSubmissions(filters);

                // Set data array directly from response
                setHistory(Array.isArray(response) ? response : response.data || []);
            } catch (error) {
                console.error('Error fetching submission history:', error);
            }
        }
    }, [activeTab, filters]);

    useEffect(() => {
        fetchHistory();
    }, [fetchHistory]);

    // Filter helper methods
    const addFilter = () => setFilters([...filters, { field: '', operator: '', value: '' }]);

    const updateFilter = (index: number, key: string, value: string) => {
        const newFilters = [...filters];
        (newFilters[index] as any)[key] = value;
        setFilters(newFilters);
    };

    const removeFilter = (index: number) => setFilters(filters.filter((_, i) => i !== index));

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        if (type === 'number') {
            const num = Number.parseFloat(value);
            setFormData(prev => ({
                ...prev,
                [name]: Number.isNaN(num) ? 0 : Math.max(0, num)
            }));
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleSubmit = async () => {
        try {
            const enabledFields = new Set(config.filter(field => field.isInForm).map(field => field.key));
            const newFormData = {
                ...Object.fromEntries(Object.entries(formData).filter(([key]) => enabledFields.has(key))),
                data_resource: "Form Submission"
            };
            await submitData(newFormData, user?.email || 'Unknown');
            showToast("Data submitted successfully!");
            resetFormData(config);
        } catch (error) {
            console.error("Submission failed:", error);
            showModal({
                title: 'Submission Failed',
                message: (error as Error).message,
                type: 'error'
            });
        }
    };

    const csvLoading = configLoading || (collectionPoints.isLoading && config.some(field =>
        field.isInForm && field.key === 'collection_point_id'));

    const handleDownloadTemplate = () => {
        try {
            const fields = getSubmissionCsvFields(config);
            const points = createCsvCollectionPointLookup(collectionPoints.allPoints);
            const csv = generateSubmissionCsvTemplate(fields, points.choices);
            saveAs(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'waste_submission_template.csv');
        } catch (error) {
            setValidationErrors([{ row: 'Template', message: error instanceof Error ? error.message : String(error) }]);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => {
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        if (uploadProgress !== null) return;
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            setSelectedFile(files[0]);
            console.log("File dropped:", files[0].name);
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            setSelectedFile(e.target.files[0]);
            console.log("File selected:", e.target.files[0].name);
        }
    };

    const handleRemoveFile = () => {
        setSelectedFile(null);
        setValidationErrors([]);
        const input = document.getElementById('file-upload') as HTMLInputElement;
        if (input) input.value = '';
    };


    const handleUpload = async () => {
        if (!selectedFile || uploadProgress !== null) return;
        setValidationErrors([]);
        setUploadProgress('Checking CSV…');
        try {
            const text = await selectedFile.text();
            const fields = getSubmissionCsvFields(config);
            const points = createCsvCollectionPointLookup(collectionPoints.allPoints);
            const { rows: data, errors } = validateSubmissionCsv(parseSubmissionCsv(text, fields), fields, points);

            if (errors.length > 0) {
                setValidationErrors(errors.map(error => ({ row: `Row ${error.line}, ${error.column}`, message: error.message })));
                return;
            }
            if (!data.length) {
                setValidationErrors([{ row: 'Entries', message: 'Enter at least one row in the columns on the left.' }]);
                return;
            }

            const batchId = `BATCH-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
            const reportProgress = (count: number) => setUploadProgress(`${count} of ${data.length} rows confirmed`);
            reportProgress(0);
            await uploadCsvChunks(data, batchId, records => submitData(records, user?.email || 'Unknown'), reportProgress);
            showToast(`Successfully uploaded batch with ${data.length} records!`);
            handleRemoveFile();
            setActiveTab('history');
        } catch (error) {
            setValidationErrors([{ row: 'Upload', message: error instanceof Error ? error.message : String(error) }]);
        } finally {
            setUploadProgress(null);
        }
    };

    const tabStyle = (tab: Tabs) => ({
        padding: '0.75rem 1.5rem',
        cursor: 'pointer',
        borderBottom: activeTab === tab ? '3px solid var(--sidebar-primary)' : '3px solid transparent',
        color: activeTab === tab ? 'var(--sidebar-primary)' : 'var(--text)',
        fontWeight: activeTab === tab ? 600 : 400,
        backgroundColor: 'transparent',
        borderTop: 'none',
        borderLeft: 'none',
        borderRight: 'none',
        fontSize: '1rem',
        transition: 'all 0.2s ease'
    });

    const getStatusClass = (status: string): string => {
        switch (status) {
            case 'Pending': return 'status-badge--warning';
            case 'Approved': return 'status-badge--success';
            case 'Rejected': return 'status-badge--danger';
            default: return 'status-badge--neutral';
        }
    };

    const DISPOSAL_METHOD_OPTIONS = [
        { value: "Composting", label: "Composting" },
        { value: "Anaerobic Digestion", label: "Anaerobic Digestion" },
        { value: "Recycling", label: "Recycling" },
        { value: "Landfill", label: "Landfill" },
    ];

    function renderFormField(
        key: string,
        type: string,
        formattedType: string,
        value: unknown,
        handleChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void,
        formData: Record<string, unknown> = {}
    ) {
        if (type === 'boolean') {
            return (
                <select
                    name={key}
                    value={formData[key] === true ? 'true' : 'false'}
                    onChange={(e) => {
                        const isTrue = e.target.value === 'true';
                        handleChange({
                            target: { name: key, value: isTrue }
                        } as unknown as React.ChangeEvent<HTMLSelectElement>);
                    }}
                    className="form-input"
                >
                    <option value="true">True</option>
                    <option value="false">False</option>
                </select>
            );
        }

        if (key === 'collection_point_id') {
            return (
                <select
                    name={key}
                    value={String(formData[key] ?? '')}
                    onChange={handleChange}
                    className="form-input"
                >
                    {CollectionPointUtil.getDropdownList(collectionPoints.allPoints).map(option => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>
            );
        }

        if (key === 'main_disposal_method') {
            return (
                <select
                    name={key}
                    value={String(formData[key] ?? '')}
                    onChange={handleChange}
                    className="form-input"
                >
                    <option value="">Select Method</option>
                    {DISPOSAL_METHOD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                            {opt.label}
                        </option>
                    ))}
                </select>
            );
        }

        return (
            <input
                type={formattedType}
                name={key}
                value={String(value ?? '')}
                onChange={handleChange}
                className="form-input"
                min={(type === 'numeric' || type === 'integer') ? 0 : undefined}
            />
        );
    }

    return (
        <div className="dashboard-card">
            <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border)', marginBottom: '2rem' }}>
                <button style={tabStyle('submit')} onClick={() => setActiveTab('submit')}>Submission Form</button>
                <button style={tabStyle('upload')} onClick={() => setActiveTab('upload')}>Upload CSV</button>
                <button style={tabStyle('history')} onClick={() => setActiveTab('history')}>Previous Submissions</button>
                {canConfigureForm && (
                    <button style={tabStyle('config')} onClick={() => setActiveTab('config')}>Form Configuration</button>
                )}
            </div>

            {activeTab === 'config' && (
                <div style={{ padding: '1rem' }}>
                    <h3 className="green-header">Select Fields for Submission Form</h3>
                    <ul style={{ listStyle: 'none', padding: 0 }}>
                        {config.filter(field => field.isPublic).map(field => (
                            <li key={field.key} style={{ padding: '0.5rem 0', borderBottom: '1px solid var(--border)' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                                    <input type="checkbox" checked={field.isInForm} disabled={isUpdatingConfig} onChange={() => toggleField(field.key)} />
                                    {field.label}{field.unit ? ` (${field.unit})` : ''}
                                </label>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {activeTab === 'submit' && (
                <div className="form-grid">
                    <div className="form-box">
                        {config.map(({ key, label, type, formattedType, isInForm, unit }) => {
                            if (!isInForm) return null;
                            const value = formData[key];
                            return (
                                <div key={key} className="form-group">
                                    <label className="form-label" style={{ color: '#000000' }}>
                                         {label}{unit ? ` (${unit})` : ''}
                                    </label>
                                    {renderFormField(key, type ?? '', formattedType ?? '', value, handleChange, formData)}
                                </div>
                            );
                        })}

                        <button
                            onClick={handleSubmit}
                            className="btn-action"
                            style={{ marginTop: '1rem' }}
                        >
                            Submit
                        </button>
                    </div>
                </div>
            )}

            {activeTab === 'upload' && (
                <div style={{ textAlign: 'center' }}>
                    <div
                        className={`upload-box ${isDragging ? 'dragging' : ''}`}
                        style={{
                            width: '100%',
                            maxWidth: '600px',
                            margin: '0 auto 1.5rem auto',
                            border: isDragging ? '2px dashed var(--sidebar-primary)' : '2px dashed var(--border)',
                            backgroundColor: isDragging ? 'var(--accent-bg)' : 'transparent',
                            transition: 'all 0.2s ease',
                            cursor: 'pointer',
                            position: 'relative',
                            padding: '3rem 2rem'
                        }}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => document.getElementById('file-upload')?.click()}
                    >
                        <input
                            type="file"
                            id="file-upload"
                            accept=".csv"
                            disabled={uploadProgress !== null}
                            style={{ display: 'none' }}
                            onChange={handleFileSelect}
                        />
                        <div style={{ fontSize: '2.5rem', marginBottom: '1rem' }}></div>
                        <p style={{ margin: 0, fontSize: '1.1rem', fontWeight: 500 }}>
                            {selectedFile ? `Selected: ${selectedFile.name}` : 'Drag and drop your CSV here'}
                        </p>
                        <p style={{ margin: '0.5rem 0 0 0', opacity: 0.6, fontSize: '0.9rem' }}>
                            or click to browse files
                        </p>
                    </div>
                    <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', alignItems: 'center' }}>
                        <button
                            onClick={handleDownloadTemplate}
                            disabled={csvLoading}
                            className="btn-action"
                            style={{ backgroundColor: '#ffffff', color: 'var(--sidebar-primary)', border: '1px solid var(--sidebar-primary)' }}
                        >
                            Download CSV Template
                        </button>
                        {selectedFile && (
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button
                                    className="btn-action"
                                    onClick={handleUpload}
                                    disabled={csvLoading || uploadProgress !== null}
                                >
                                    Upload {selectedFile.name}
                                </button>
                                <button
                                    className="btn-action"
                                    style={{ backgroundColor: '#fee2e2', color: '#991b1b', border: '1px solid #fee2e2' }}
                                    onClick={handleRemoveFile}
                                    disabled={uploadProgress !== null}
                                >
                                    Remove
                                </button>
                            </div>
                        )}
                    </div>
                    <p style={{ marginTop: '1rem', fontSize: '0.85rem', color: '#666' }}>
                        Enter records on the left. Copy the sample row or individual accepted values from the right.
                    </p>

                    {uploadProgress && <p role="status">{uploadProgress}</p>}
                    {validationErrors.length > 0 && (
                        <div style={{
                            marginTop: '2rem',
                            textAlign: 'left',
                            backgroundColor: '#fff1f2',
                            border: '1px solid #fecdd3',
                            borderRadius: '0.5rem',
                            padding: '1.5rem',
                            maxWidth: '800px',
                            margin: '2rem auto 0 auto'
                        }}>
                            <h4 style={{ color: '#991b1b', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                Upload issues ({validationErrors.length})
                            </h4>
                            <div style={{
                                maxHeight: '300px',
                                overflowY: 'auto',
                                fontSize: '0.9rem',
                                color: '#7f1d1d'
                            }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead>
                                    <tr style={{ textAlign: 'left', borderBottom: '1px solid #fecdd3' }}>
                                        <th style={{ padding: '0.5rem' }}>Location</th>
                                        <th style={{ padding: '0.5rem' }}>Error Description</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {validationErrors.map((err, idx) => (
                                        <tr key={idx} style={{ borderBottom: '1px solid #fff1f2' }}>
                                            <td style={{ padding: '0.5rem', fontWeight: 600, verticalAlign: 'top', whiteSpace: 'nowrap' }}>{err.row}</td>
                                            <td style={{ padding: '0.5rem' }}>{err.message}</td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'history' && (
                <div>
                    {/* Filtering Controls */}
                    <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <button onClick={addFilter} className="btn-action btn-approve">Add Filter</button>
                    </div>

                    {filters.map((filter, index) => {
                        const isDate = filter.field === 'date';
                        return (
                            <div key={index} style={{ marginBottom: '0.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                <FilterFieldDropdown
                                    value={filter.field}
                                    onChange={(value) => updateFilter(index, 'field', value)}
                                    style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                    placeholder="Select Field"
                                    fields={[
                                        { key: 'status', label: 'Status' },
                                        { key: 'data_resource', label: 'Submission Type' },
                                        { key: 'date', label: 'Date' },
                                    ]}
                                />

                                {filter.field && isDate && (
                                    <FilterOperatorDropdown
                                        value={filter.operator}
                                        onChange={(value) => updateFilter(index, 'operator', value)}
                                        style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                        fieldType="date"
                                    />
                                )}

                                {filter.field && (!isDate || filter.operator) && (
                                    filter.field === 'status' ? (
                                        <FilterDropdown
                                            value={filter.value}
                                            onChange={(value) => updateFilter(index, 'value', value)}
                                            style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                            options={[
                                                { value: '', label: 'Select Status' },
                                                { value: 'Pending', label: 'Pending' },
                                                { value: 'Approved', label: 'Approved' },
                                                { value: 'Rejected', label: 'Rejected' },
                                            ]}
                                        />
                                    ) : filter.field === 'data_resource' ? (
                                        <FilterDropdown
                                            value={filter.value}
                                            onChange={(value) => updateFilter(index, 'value', value)}
                                            style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                            options={[
                                                { value: '', label: 'Select Type' },
                                                { value: 'Form Submission', label: 'Form Submission' },
                                                { value: 'Batch Upload', label: 'Batch Upload' },
                                            ]}
                                        />
                                    ) : (
                                        <FilterValueInput
                                            type={isDate ? 'date' : 'text'}
                                            value={filter.value}
                                            onChange={(e) => updateFilter(index, 'value', e.target.value)}
                                            placeholder="Value"
                                            style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                        />
                                    )
                                )}

                                <FilterRemoveButton onClick={() => removeFilter(index)} />
                            </div>
                        );
                    })}

                    <table className="data-table">
                        <thead>
                        <tr>
                            <th>Submission Type</th>
                            <th>Date</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                        </thead>
                        <tbody>
                        {history.map((item, idx) => (
                            <tr key={item.batch_id || item.id || idx}>
                                <td style={{ fontWeight: 500 }}>
                                    {item.is_batch ? (
                                        <span>Batch Upload ({item.record_count} records)</span>
                                    ) : (
                                        <span>Form Submission</span>
                                    )}
                                </td>
                                <td>{item.date}</td>
                                <td>
                                        <span className={`status-badge ${getStatusClass(item.status)}`}>
                                            {item.status}
                                        </span>
                                </td>
                                <td>
                                    <Link
                                        to={item.is_batch ? `/view/batch/${item.batch_id}` : `/view/${item.id}`}
                                        className="btn-action"
                                    >
                                        View
                                    </Link>
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

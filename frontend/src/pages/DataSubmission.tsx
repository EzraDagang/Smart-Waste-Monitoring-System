import { useEffect, useState, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getAllSubmissions, submitData } from '../services/submissionService.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useNotification } from '../context/NotificationContext';
import { type FieldConfig } from "../types/FieldConfig.ts";
import { useColumnConfig } from "../hooks/useColumnConfig.ts";
import { useSessionStorageState } from '../hooks/useSessionStorageState';

const FILTERS_STORAGE_KEY = 'dataSubmission.filters';
type SubmissionFilter = { field: string; operator: string; value: string };

export const DataSubmission = () => {
    type FormFieldValue = string | number | boolean;
    type Tabs = 'submit' | 'upload' | 'history';
    const { user } = useAuth();
    const { showToast, showModal } = useNotification();
    const location = useLocation();
    const [activeTab, setActiveTab] = useState<Tabs>('submit');
    const [history, setHistory] = useState<any[]>([]);
    const { data: config = [] } = useColumnConfig();
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [validationErrors, setValidationErrors] = useState<{ row: string; message: string }[]>([]);
    const [formData, setFormData] = useState<Record<string, FormFieldValue>>({});

    // Filter state for Previous Submissions
    const [filters, setFilters] = useSessionStorageState<SubmissionFilter[]>(FILTERS_STORAGE_KEY, []);

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const tab = params.get('tab') as 'submit' | 'upload' | 'history';
        if (tab && ['submit', 'upload', 'history'].includes(tab)) {
            setActiveTab(tab);
        }
    }, [location.search]);

    const resetFormData = (columnConfig: FieldConfig[]) => {
        const formData = columnConfig.reduce<Record<string, FormFieldValue>>((form, c) => {
            const key = c.key;

            if (c.type === "numeric" || c.type === "integer") form[key] = 0;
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
            const newFormData = {
                ...formData,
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

    const handleDownloadTemplate = () => {
        const a = document.createElement('a');
        a.href = '/template.zip';
        a.download = 'waste_submission_template.zip';
        a.click();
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

    const validateCSV = (text: string): { data: any[], errors: { row: string, message: string }[] } => {
        const lines = text.split('\n').map(l => l.trim()).filter(line => line !== '');
        const errors: { row: string, message: string }[] = [];

        if (lines.length < 2) {
            errors.push({ row: 'System', message: 'File is empty or missing data rows.' });
            return { data: [], errors };
        }

        const headers = lines[0].split(',').map(h => h.trim());
        const expectedHeaders = [
            'date', 'wet_waste_mix', 'dry_waste_landscape', 'food_waste_compost_open_air',
            'food_waste_anaerobic_digestion', 'green_waste_compost_open_air', 'textile_waste_recycled_reused',
            'waste_separated_collected', 'used_cooking_oil', 'aerobic_composting', 'anaerobic_composting',
            'waste_composted', 'waste_to_landfill', 'main_disposal_method', 'main_collection_area', 'data_resource'
        ];

        if (headers.length !== expectedHeaders.length) {
            errors.push({ row: 'Header', message: `Header count mismatch. Expected ${expectedHeaders.length}, found ${headers.length}.` });
        } else {
            for (let i = 0; i < expectedHeaders.length; i++) {
                if (headers[i] !== expectedHeaders[i]) {
                    errors.push({ row: 'Header', message: `Header mismatch at column ${i + 1}. Expected "${expectedHeaders[i]}", found "${headers[i]}".` });
                }
            }
        }

        if (errors.length > 0) return { data: [], errors };

        const allowedMethods = ['Composting', 'Anaerobic Digestion', 'Recycling', 'Landfill'];
        const allowedZones = [
            '1st Residential College (Kolej Kediaman Tuanku Abdul Rahman)', '2nd Residential College (Kolej Kediaman Tuanku Bahiyah)', '3rd Residential College (Kolej Kediaman Tuanku Kurshiah)', '4th Residential College (Kolej Kediaman Bestari)', '5th Residential College (Kolej Kediaman Dayasari)', '6th Residential College (Kolej Kediaman Ibnu Sina)', '7th Residential College (Kolej Kediaman Za\'ba)', '8th Residential College (Kolej Kediaman Kinabalu)', '9th Residential College (Kolej Kediaman Tun Syed Zahiruddin)', '10th Residential College (Kolej Kediaman Tun Ahmad Zaidi)', '11th Residential College (Kolej Kediaman Ungku Aziz)', '12th Residential College (Kolej Kediaman Raja Dr. Nazrin Shah)', '13th Residential College (KK13)', 'Faculty of Computer Science and Information Technology (FCSIT/FSKTM)', 'Faculty of Engineering', 'Faculty of Science', 'Faculty of Medicine', 'Faculty of Dentistry', 'Faculty of Pharmacy', 'Faculty of Law', 'Faculty of Business and Economics', 'Faculty of Built Environment', 'Faculty of Arts and Social Sciences', 'Faculty of Languages and Linguistics', 'Faculty of Education', 'Academy of Islamic Studies', 'Academy of Malay Studies', 'Centre for Foundation Studies (PASUM)', 'Sports and Exercise Sciences Centre', 'Cultural Centre (Pusat Kebudayaan)', 'Universiti Malaya Centre for Continuing Education (UMCCeD)', 'Chancellery (Pansor)', 'Universiti Malaya Medical Centre (UMMC/PPUM)', 'Main Library (Universiti Malaya Library)', 'Institute for Advanced Studies (IAS)', 'Asia-Europe Institute (AEI)', 'International Institute of Public Policy and Management (INPUMA)', 'Perdanasiswa Complex (Student Affairs Department/HEP)', 'Dewan Tunku Canselor (DTC)', 'UM Arena Complex / Varsity Stadium'
        ];

        const payload: any[] = [];
        for (let i = 1; i < lines.length; i++) {
            const values = lines[i].split(',').map(v => v.trim());
            const rowLabel = `Row ${i + 1}`;
            if (values.length !== expectedHeaders.length) {
                errors.push({ row: rowLabel, message: `Column count mismatch (expected ${expectedHeaders.length}, found ${values.length}).` });
                continue;
            }
            const row: any = {};
            let rowHasError = false;
            expectedHeaders.forEach((header, index) => {
                const val = values[index];
                if (['wet_waste_mix', 'dry_waste_landscape', 'food_waste_compost_open_air', 'food_waste_anaerobic_digestion', 'green_waste_compost_open_air', 'textile_waste_recycled_reused', 'waste_separated_collected', 'used_cooking_oil', 'aerobic_composting', 'anaerobic_composting', 'waste_composted', 'waste_to_landfill'].includes(header)) {
                    if (val === '') { errors.push({ row: rowLabel, message: `${header} cannot be empty.` }); rowHasError = true; }
                    else {
                        const num = Number.parseFloat(val);
                        if (Number.isNaN(num)) { errors.push({ row: rowLabel, message: `${header} must be a valid number (found "${val}").` }); rowHasError = true; }
                        else if (num < 0) { errors.push({ row: rowLabel, message: `${header} must be a positive number (found "${val}").` }); rowHasError = true; }
                        else row[header] = num;
                    }
                } else if (header === 'date') {
                    if (!val) {
                        errors.push({ row: rowLabel, message: 'date cannot be empty.' });
                        rowHasError = true;
                    } else if (!/^\d{2}\/\d{2}\/\d{4}$/.test(val)) {
                        errors.push({ row: rowLabel, message: `date must be in DD/MM/YYYY format (found "${val}").` });
                        rowHasError = true;
                    } else {
                        const [day, month, year] = val.split('/').map(Number);
                        const d = new Date(year, month - 1, day);
                        if (Number.isNaN(d.getTime()) || d.getDate() !== day || d.getMonth() !== month - 1 || d.getFullYear() !== year) {
                            errors.push({ row: rowLabel, message: `Invalid chronological date: "${val}".` });
                            rowHasError = true;
                        } else {
                            row[header] = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                        }
                    }
                }
                else if (header === 'main_disposal_method') {
                    if (!allowedMethods.includes(val)) { errors.push({ row: rowLabel, message: `Invalid main_disposal_method "${val}". Allowed: ${allowedMethods.join(', ')}.` }); rowHasError = true; }
                    else row[header] = val;
                } else if (header === 'main_collection_area') {
                    if (!allowedZones.includes(val)) { errors.push({ row: rowLabel, message: `Invalid main_collection_area "${val}". Did you spell it correctly?` }); rowHasError = true; }
                    else row[header] = val;
                }
            });
            if (!rowHasError) payload.push(row);
        }
        return { data: payload, errors };
    };

    const handleUpload = () => {
        if (!selectedFile) return;
        setValidationErrors([]);

        const reader = new FileReader();
        reader.onload = async (e) => {
            const text = e.target?.result as string;
            const { data, errors } = validateCSV(text);

            if (errors.length > 0) {
                setValidationErrors(errors);
                return;
            }

            try {
                const batchId = `BATCH-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

                for (const row of data) {
                    await submitData({ ...row, data_resource: "Batch Upload", batch_id: batchId }, user?.email || 'Unknown');
                }
                showToast(`Successfully uploaded batch with ${data.length} records!`);
                handleRemoveFile();
                setActiveTab('history');
            } catch (err: any) {
                setValidationErrors([{ row: 'Server', message: err.message }]);
            }
        };
        reader.readAsText(selectedFile);
    };

    const tabStyle = (tab: 'submit' | 'upload' | 'history') => ({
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

    const getStatusStyles = (status: string): React.CSSProperties => {
        switch (status) {
            case 'Pending':
                return { backgroundColor: '#fef9c3', color: '#854d0e' };
            case 'Approved':
                return { backgroundColor: '#dcfce7', color: '#166534' };
            case 'Rejected':
                return { backgroundColor: '#fee2e2', color: '#991b1b' };
            default:
                return { backgroundColor: 'transparent', color: 'inherit' };
        }
    };

    const COLLECTION_AREA_OPTIONS = [
        { value: "1st Residential College (Kolej Kediaman Tuanku Abdul Rahman)", label: "1st Residential College" },
        { value: "2nd Residential College (Kolej Kediaman Tuanku Bahiyah)", label: "2nd Residential College" },
        { value: "3rd Residential College (Kolej Kediaman Tuanku Kurshiah)", label: "3rd Residential College" },
        { value: "4th Residential College (Kolej Kediaman Bestari)", label: "4th Residential College" },
        { value: "5th Residential College (Kolej Kediaman Dayasari)", label: "5th Residential College" },
        { value: "6th Residential College (Kolej Kediaman Ibnu Sina)", label: "6th Residential College" },
        { value: "7th Residential College (Kolej Kediaman Za'ba)", label: "7th Residential College" },
        { value: "8th Residential College (Kolej Kediaman Kinabalu)", label: "8th Residential College" },
        { value: "9th Residential College (Kolej Kediaman Tun Syed Zahiruddin)", label: "9th Residential College" },
        { value: "10th Residential College (Kolej Kediaman Tun Ahmad Zaidi)", label: "10th Residential College" },
        { value: "11th Residential College (Kolej Kediaman Ungku Aziz)", label: "11th Residential College" },
        { value: "12th Residential College (Kolej Kediaman Raja Dr. Nazrin Shah)", label: "12th Residential College" },
        { value: "13th Residential College (KK13)", label: "13th Residential College" },
        { value: "Faculty of Computer Science and Information Technology (FCSIT/FSKTM)", label: "Faculty of Computer Science and Information Technology" },
        { value: "Faculty of Engineering", label: "Faculty of Engineering" },
        { value: "Faculty of Science", label: "Faculty of Science" },
        { value: "Faculty of Medicine", label: "Faculty of Medicine" },
        { value: "Faculty of Dentistry", label: "Faculty of Dentistry" },
        { value: "Faculty of Pharmacy", label: "Faculty of Pharmacy" },
        { value: "Faculty of Law", label: "Faculty of Law" },
        { value: "Faculty of Business and Economics", label: "Faculty of Business and Economics" },
        { value: "Faculty of Built Environment", label: "Faculty of Built Environment" },
        { value: "Faculty of Arts and Social Sciences", label: "Faculty of Arts and Social Sciences" },
        { value: "Faculty of Languages and Linguistics", label: "Faculty of Languages and Linguistics" },
        { value: "Faculty of Education", label: "Faculty of Education" },
        { value: "Academy of Islamic Studies", label: "Academy of Islamic Studies" },
        { value: "Academy of Malay Studies", label: "Academy of Malay Studies" },
        { value: "Centre for Foundation Studies (PASUM)", label: "Centre for Foundation Studies" },
        { value: "Sports and Exercise Sciences Centre", label: "Sports and Exercise Sciences Centre" },
        { value: "Cultural Centre (Pusat Kebudayaan)", label: "Cultural Centre" },
        { value: "Universiti Malaya Centre for Continuing Education (UMCCeD)", label: "Universiti Malaya Centre for Continuing Education" },
        { value: "Chancellery (Pansor)", label: "Chancellery" },
        { value: "Universiti Malaya Medical Centre (UMMC/PPUM)", label: "Universiti Malaya Medical Centre" },
        { value: "Main Library (Universiti Malaya Library)", label: "Main Library" },
        { value: "Institute for Advanced Studies (IAS)", label: "Institute for Advanced Studies" },
        { value: "Asia-Europe Institute (AEI)", label: "Asia-Europe Institute" },
        { value: "International Institute of Public Policy and Management (INPUMA)", label: "International Institute of Public Policy and Management" },
        { value: "Perdanasiswa Complex (Student Affairs Department/HEP)", label: "Perdanasiswa Complex" },
        { value: "Dewan Tunku Canselor (DTC)", label: "Dewan Tunku Canselor" },
        { value: "UM Arena Complex / Varsity Stadium", label: "UM Arena Complex / Varsity Stadium" },
    ];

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

        if (key === 'main_collection_area' || key === 'main_disposal_method') {
            const isArea = key === 'main_collection_area';
            const options = isArea ? COLLECTION_AREA_OPTIONS : DISPOSAL_METHOD_OPTIONS;
            const placeholder = isArea ? 'Select Area' : 'Select Method';

            return (
                <select
                    name={key}
                    value={String(formData[key] ?? '')}
                    onChange={handleChange}
                    className="form-input"
                >
                    <option value="">{placeholder}</option>
                    {options.map((opt) => (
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
            </div>

            {activeTab === 'submit' && (
                <div className="form-grid">
                    <div className="form-box">
                        {config.map(({ key, label, type, formattedType, isInForm }) => {
                            if (!isInForm) return null;
                            const value = formData[key];
                            return (
                                <div key={key} className="form-group">
                                    <label className="form-label" style={{ color: '#000000' }}>
                                        {label}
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
                            className="btn-action"
                            style={{ backgroundColor: '#ffffff', color: 'var(--sidebar-primary)', border: '1px solid var(--sidebar-primary)' }}
                        >
                            Download Template Package
                        </button>
                        {selectedFile && (
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button
                                    className="btn-action"
                                    onClick={handleUpload}
                                >
                                    Upload {selectedFile.name}
                                </button>
                                <button
                                    className="btn-action"
                                    style={{ backgroundColor: '#fee2e2', color: '#991b1b', border: '1px solid #fee2e2' }}
                                    onClick={handleRemoveFile}
                                >
                                    Remove
                                </button>
                            </div>
                        )}
                    </div>
                    <p style={{ marginTop: '1rem', fontSize: '0.85rem', color: '#666' }}>
                        This package contains the CSV template and a description file for accepted disposal methods and collection areas.
                    </p>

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
                                Validation Errors ({validationErrors.length})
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
                            <p style={{ marginTop: '1rem', fontSize: '0.8rem', fontStyle: 'italic', color: '#991b1b' }}>
                                Please correct these issues in your CSV and try uploading again.
                            </p>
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
                                <select
                                    value={filter.field}
                                    onChange={(e) => updateFilter(index, 'field', e.target.value)}
                                    style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                >
                                    <option value="">Select Field</option>
                                    <option value="status">Status</option>
                                    <option value="data_resource">Submission Type</option>
                                    <option value="date">Date</option>
                                </select>

                                {filter.field && isDate && (
                                    <select
                                        value={filter.operator}
                                        onChange={(e) => updateFilter(index, 'operator', e.target.value)}
                                        style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                    >
                                        <option value="">Select Operation</option>
                                        <option value=">">After</option>
                                        <option value="<">Before</option>
                                        <option value="=">On</option>
                                    </select>
                                )}

                                {filter.field && (!isDate || filter.operator) && (
                                    filter.field === 'status' ? (
                                        <select
                                            value={filter.value}
                                            onChange={(e) => updateFilter(index, 'value', e.target.value)}
                                            style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                        >
                                            <option value="">Select Status</option>
                                            <option value="Pending">Pending</option>
                                            <option value="Approved">Approved</option>
                                            <option value="Rejected">Rejected</option>
                                        </select>
                                    ) : filter.field === 'data_resource' ? (
                                        <select
                                            value={filter.value}
                                            onChange={(e) => updateFilter(index, 'value', e.target.value)}
                                            style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                        >
                                            <option value="">Select Type</option>
                                            <option value="Form Submission">Form Submission</option>
                                            <option value="Batch Upload">Batch Upload</option>
                                        </select>
                                    ) : (
                                        <input
                                            type={isDate ? 'date' : 'text'}
                                            value={filter.value}
                                            onChange={(e) => updateFilter(index, 'value', e.target.value)}
                                            placeholder="Value"
                                            style={{ padding: '0.25rem 0.5rem', borderRadius: '0.5rem', border: '1px solid var(--border)', height: '2.5rem', fontSize: '1rem' }}
                                        />
                                    )
                                )}

                                <img
                                    src="/circle-minus.png"
                                    alt="Remove"
                                    onClick={() => removeFilter(index)}
                                    style={{ width: '1.5rem', height: '1.5rem', cursor: 'pointer', transition: 'filter 0.2s' }}
                                />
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
                                        <span style={{
                                            padding: '0.25rem 0.5rem',
                                            borderRadius: '0.25rem',
                                            fontWeight: 500,
                                            fontSize: '0.875rem',
                                            ...getStatusStyles(item.status)
                                        }}>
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

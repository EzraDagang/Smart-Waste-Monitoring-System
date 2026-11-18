import '../styles/reports.css';
import {useRef, useState} from 'react';

import type {ReportsState} from '../types/report';
import useReports from '../hooks/useReports';
import createMockReportServices from '../services/mockReportService';
import ReportTemplateUpload from '../components/reports/ReportTemplateUpload';
import GraphCaptionEditor from '../components/reports/GraphCaptionEditor';

// Temporary UI limits for mock reports.
const limits = {maxTemplateBytes: 10 * 1024 * 1024, maxCaptionLength: 500, minYear: 2000, maxYear: new Date().getFullYear()};
type Template = Awaited<ReturnType<ReportsState['loadTemplate']>>;
type Limits = typeof limits;
// A09: convenience checks only; the backend must inspect the actual archive.
// Check for existence of file, file format, file is not empty and less than specified bytes
function validateTemplateFileClientSide(file: File | null, maxBytes: number): string | null {
    if (!file) return 'Select a DOCX template.';
    if (!/\.docx$/i.test(file.name)) return 'The template must be a .docx file.';
    if (file.size === 0) return 'The template file is empty.';
    if (file.size > maxBytes) return `The template must be less than ${maxBytes} bytes.`;
    return null;
}

// A08: the backend must independently repeat these checks.
function validateReportForm(
    values: { templateId: string; year: string; captions: Record<string, string> },
    template: Template | null,
    limits: Limits,
): string[] {
    const errors: string[] = [];

    if (!values.templateId || template?.id !== values.templateId) errors.push('Select a loaded template version.');

    const year = Number(values.year);
    if (!/^\d{4}$/.test(values.year) || !Number.isInteger(year) || year < limits.minYear || year > limits.maxYear) {
        errors.push(`Enter a reporting year from ${limits.minYear} to ${limits.maxYear}.`);
    }

    const supported = new Set(template?.graphs?.map(graph => graph.id) ?? []);

    for (const [id, caption] of Object.entries(values.captions)) {
        if (!supported.has(id)) errors.push(`Unsupported graph caption: ${id}.`);
        if (caption.length > limits.maxCaptionLength) errors.push(`Caption for ${id} exceeds ${limits.maxCaptionLength} characters.`);
    }
    return errors;
}

// A01: mock data only until real report services are implemented.
export default function Reports() {
    const [reportServices] = useState(createMockReportServices);
    const reports = useReports(reportServices);
    const [file, setFile] = useState<File | null>(null);
    const [name, setName] = useState('');
    const [uploadError, setUploadError] = useState('');
    const [uploading, setUploading] = useState(false);
    const [templateId, setTemplateId] = useState('');
    const [template, setTemplate] = useState<Template | null>(null);
    const [loadingTemplate, setLoadingTemplate] = useState(false);
    const [year, setYear] = useState('');
    const [captions, setCaptions] = useState<Record<string, string>>({});
    const [errors, setErrors] = useState<string[]>([]);
    const [success, setSuccess] = useState('');
    const [generating, setGenerating] = useState(false);
    const uploadLock = useRef(false);
    const generationLock = useRef(false);
    const selectionVersion = useRef(0);

    // A02
    function handleTemplateFileChange(nextFile: File | null) {
        setFile(nextFile);
        setSuccess('');
        setUploadError(nextFile ? validateTemplateFileClientSide(nextFile, limits.maxTemplateBytes) ?? '' : '');
    }

    // A03
    async function handleUploadTemplate() {
        if (uploadLock.current) return;
        const error = validateTemplateFileClientSide(file, limits.maxTemplateBytes);
        if (error || !file || !name.trim()) {
            setUploadError(error ?? 'Enter a template name.');
            return;
        }
        uploadLock.current = true;
        setUploading(true);
        setUploadError('');
        setSuccess('');
        try {
            await reports.uploadTemplate(file, name.trim());
            setSuccess('Template version uploaded.');
        } catch (error) {
            setUploadError(error instanceof Error ? error.message : 'Unable to upload the template.');
        } finally {
            uploadLock.current = false;
            setUploading(false);
        }
    }

    // A04: invalidate old metadata immediately; ignore out-of-order responses.
    async function handleTemplateChange(id: string) {
        const version = ++selectionVersion.current;
        setTemplateId(id);
        setTemplate(null);
        setCaptions({});
        setErrors([]);
        setSuccess('');
        setLoadingTemplate(Boolean(id));
        if (!id) return;
        try {
            const loaded = await reports.loadTemplate(id);
            if (version !== selectionVersion.current) return;
            if (loaded.id !== id) throw new Error('The loaded template does not match the selected version.');
            setTemplate(loaded);
        } catch (error) {
            if (version === selectionVersion.current) setErrors([error instanceof Error ? error.message : 'Unable to load the template.']);
        } finally {
            if (version === selectionVersion.current) setLoadingTemplate(false);
        }
    }

    // A05
    function handleYearChange(value: string) {
        setYear(value);
        setErrors([]);
        setSuccess('');
    }

    // A06
    function handleCaptionChange(graphId: string, text: string) {
        if (!template?.graphs?.some(graph => graph.id === graphId)) return;
        setCaptions(previous => ({...previous, [graphId]: text}));
        setErrors([]);
        setSuccess('');
    }

    // A07: a ref also prevents duplicate calls before React rerenders.
    async function handleGenerateReport() {
        if (generationLock.current || loadingTemplate) return;
        const validation = validateReportForm({templateId, year, captions}, template, limits);
        setErrors(validation);
        setSuccess('');
        if (validation.length) return;
        generationLock.current = true;
        setGenerating(true);
        try {
            const result = await reports.generateReport({templateId, year: Number(year), captions: {...captions}});
            void result; // Mock generation rejects before returning a download.
            setSuccess('Report generated. Download requested.');
        } catch (error) {
            setErrors([error instanceof Error ? error.message : 'Unable to generate or download the report.']);
        } finally {
            generationLock.current = false;
            setGenerating(false);
        }
    }

    return (
        <div className="reports-page">
        <p className="reports-mock-notice" role="note">Sample data — templates and uploads are simulated. Report generation is not connected.</p>
            <p className="reports-description">Choose a template and reporting year, then add captions for your report graphs.</p>

            <ReportTemplateUpload file={file} name={name} error={uploadError} pending={uploading}
                                  onFileChange={handleTemplateFileChange} onNameChange={setName}
                                  onUpload={handleUploadTemplate}/>

            {reports.error && <p className="reports-feedback reports-error" role="alert">{reports.error}</p>}
            <form className="dashboard-card reports-generation" onSubmit={event => {
                event.preventDefault();
                void handleGenerateReport();
            }}>
                <fieldset disabled={generating} className="reports-fields">
                    <legend className="reports-section-title">Generate a Word report</legend>
                    <label className="form-group reports-field">Template version
                        <select className="form-input" value={templateId} disabled={reports.isLoading}
                                onChange={event => {
                                    void handleTemplateChange(event.target.value);
                                }}>
                            <option value="">Select a template</option>
                            {reports.templates.map(item => <option key={item.id}
                                                                   value={item.id}>{item.name} ({item.id})</option>)}
                        </select>
                    </label>
                    {reports.isLoading && <p role="status">Loading templates…</p>}
                    {loadingTemplate && <p role="status">Loading template fields…</p>}
                    <label className="form-group reports-field">Reporting year
                        <input className="form-input" type="number" min={limits.minYear}
                               max={limits.maxYear}
                               step="1" value={year} onChange={event => handleYearChange(event.target.value)}/>
                    </label>
                    <GraphCaptionEditor graphs={template?.graphs ?? []} captions={captions}
                                        maxLength={limits.maxCaptionLength} disabled={loadingTemplate || generating}
                                        onCaptionChange={handleCaptionChange}/>
                    <button className="btn-action btn-approve reports-primary" type="submit"
                            disabled={reports.isLoading || loadingTemplate || !template}>
                        {generating ? 'Generating…' : 'Generate and download DOCX'}
                    </button>
                </fieldset>
            </form>
            {errors.length > 0 && <ul className="reports-feedback reports-error" role="alert">{errors.map(error => <li key={error}>{error}</li>)}</ul>}
            {success && <p className="reports-feedback reports-success" role="status">{success}</p>}
        </div>
    );
}

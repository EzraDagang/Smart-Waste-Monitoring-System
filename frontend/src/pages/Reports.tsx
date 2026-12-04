import '../styles/reports.css';
import {useEffect, useRef, useState} from 'react';

import type {ReportsState} from '../types/report';
import useReports from '../hooks/useReports';
import createMockReportServices from '../services/mockReportService';
import {saveReportDownload} from '../utils/reportDownload';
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

    if (!values.templateId || template?.id !== values.templateId) errors.push('The current Annual Report template must finish loading.');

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
    const [activeTab, setActiveTab] = useState<'generate' | 'update'>('generate');
    const [reportServices] = useState(createMockReportServices);
    const reports = useReports(reportServices);
    const [file, setFile] = useState<File | null>(null);

    const [uploadError, setUploadError] = useState('');
    const [uploading, setUploading] = useState(false);
    const templateId = reports.templates[0]?.id ?? '';
    const [loaded, setLoaded] = useState<{id: string; template: Template | null; error: string}>({id: '', template: null, error: ''});
    const template = loaded.id === templateId ? loaded.template : null;
    const loadingTemplate = Boolean(templateId && loaded.id !== templateId);
    const [year, setYear] = useState('');
    const [captionInput, setCaptionInput] = useState<{id: string; values: Record<string, string>}>({id: '', values: {}});
    const captions = captionInput.id === templateId ? captionInput.values : {};
    const [errors, setErrors] = useState<string[]>([]);
    const [success, setSuccess] = useState('');
    const [generating, setGenerating] = useState(false);
    const uploadLock = useRef(false);
    const generationLock = useRef(false);
    const downloadLock = useRef(false);
    const {loadTemplate} = reports;

    // A04: automatically load the current Annual Report revision, including after upload.
    useEffect(() => {
        if (!templateId) return;
        let active = true;
        void loadTemplate(templateId).then(
            metadata => {if (active) setLoaded({id: templateId, template: metadata, error: ''});},
            error => {if (active) setLoaded({id: templateId, template: null, error: error instanceof Error ? error.message : 'Unable to load the template.'});},
        );
        return () => {active = false;};
    }, [templateId, loadTemplate]);

    // A16: no year or captions are needed to download the original template.
    async function handleDownloadTemplate() {
        if (!template || uploadLock.current || generationLock.current || downloadLock.current) return;
        downloadLock.current = true;
        setErrors([]);
        setSuccess('');
        try {
            const result = await reports.downloadTemplate(template.id);
            saveReportDownload(result.blob, result.filename);
            setSuccess('Annual Report template download requested.');
        } catch (error) {
            setErrors([error instanceof Error ? error.message : 'Unable to download the template.']);
        } finally {
            downloadLock.current = false;
        }
    }

    // A02
    function handleTemplateFileChange(nextFile: File | null) {
        setFile(nextFile);
        setSuccess('');
        setUploadError(nextFile ? validateTemplateFileClientSide(nextFile, limits.maxTemplateBytes) ?? '' : '');
    }

    // A03
    async function handleUploadTemplate() {
        if (uploadLock.current || generationLock.current || downloadLock.current) return;
        const error = validateTemplateFileClientSide(file, limits.maxTemplateBytes);
        if (error || !file) {
            setUploadError(error ?? 'Select a DOCX template.');
            return;
        }
        uploadLock.current = true;
        setUploading(true);
        setUploadError('');
        setErrors([]);
        setSuccess('');
        try {
            await reports.uploadTemplate(file, 'Annual Report');
            setSuccess('New Annual Report version is now the default.');
        } catch (error) {
            setUploadError(error instanceof Error ? error.message : 'Unable to upload the template.');
        } finally {
            uploadLock.current = false;
            setUploading(false);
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
        setCaptionInput({id: templateId, values: {...captions, [graphId]: text}});
        setErrors([]);
        setSuccess('');
    }

    // A07: a ref also prevents duplicate calls before React rerenders.
    async function handleGenerateReport() {
        if (generationLock.current || uploadLock.current || downloadLock.current || loadingTemplate) return;
        const validation = validateReportForm({templateId, year, captions}, template, limits);
        setErrors(validation);
        setSuccess('');
        if (validation.length) return;
        generationLock.current = true;
        setGenerating(true);
        try {
            const result = await reports.generateReport({templateId, year: Number(year), captions: {...captions}});
            saveReportDownload(result.blob, result.filename);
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
        <p className="reports-mock-notice" role="note">Mock mode — one Annual Report template. Uploaded revisions become the default in this session; reload restores the sample. Report generation is not connected.</p>
            <p className="reports-description">Download the current Annual Report template, upload a revised version, or enter a reporting year and graph captions.</p>

            <div className="reports-tabs" role="tablist" aria-label="Report actions">
                {([
                    {id: 'generate', label: 'Generate Annual Report'},
                    {id: 'update', label: 'Download/Update Annual Report Template'},
                ] as const).map(tab => (
                    <button key={tab.id} id={`reports-tab-${tab.id}`} type="button" role="tab"
                        aria-selected={activeTab === tab.id} aria-controls={`reports-panel-${tab.id}`}
                        tabIndex={activeTab === tab.id ? 0 : -1}
                        onClick={() => setActiveTab(tab.id)}
                        onKeyDown={event => {
                            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                            event.preventDefault();
                            const next = event.key === 'Home' ? 'generate' : event.key === 'End' ? 'update'
                                : tab.id === 'generate' ? 'update' : 'generate';
                            setActiveTab(next);
                            document.getElementById(`reports-tab-${next}`)?.focus();
                        }}>
                        {tab.label}
                    </button>
                ))}
            </div>

            {reports.error && <p className="reports-feedback reports-error" role="alert">{reports.error}</p>}
            <div id="reports-panel-generate" role="tabpanel" aria-labelledby="reports-tab-generate"
                hidden={activeTab !== 'generate'}>
            <form className="dashboard-card reports-generation" onSubmit={event => {
                event.preventDefault();
                void handleGenerateReport();
            }}>
                <fieldset disabled={generating} className="reports-fields">
                    <legend className="reports-section-title">Generate Annual Report</legend>

                    {loaded.id === templateId && loaded.error && <p className="reports-feedback reports-error" role="alert">{loaded.error}</p>}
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
                            disabled={reports.isLoading || loadingTemplate || uploading || reports.isDownloadingTemplate || !template}>
                        {generating ? 'Generating…' : 'Generate and download DOCX'}
                    </button>
                </fieldset>
            </form>
            </div>
            <div id="reports-panel-update" role="tabpanel" aria-labelledby="reports-tab-update"
                hidden={activeTab !== 'update'}>
                    <div className="dashboard-card reports-template-download">
                        <h2 className="reports-section-title">Download Annual Report Template</h2>
                        <p>Current template: <strong>{template?.name ?? 'Annual Report'}</strong></p>
                        <button className="btn-action btn-approve reports-primary" type="button"
                            disabled={!template || loadingTemplate || uploading || generating || reports.isDownloadingTemplate}
                            onClick={() => {void handleDownloadTemplate();}}>
                            {reports.isDownloadingTemplate ? 'Downloading…' : 'Download report template'}
                        </button>
                    </div>
                <ReportTemplateUpload file={file} error={uploadError} pending={uploading || generating || reports.isDownloadingTemplate}
                    onFileChange={handleTemplateFileChange} onUpload={handleUploadTemplate}/>
            </div>
            {errors.length > 0 && <ul className="reports-feedback reports-error" role="alert">{errors.map(error => <li key={error}>{error}</li>)}</ul>}
            {success && <p className="reports-feedback reports-success" role="status">{success}</p>}
        </div>
    );
}

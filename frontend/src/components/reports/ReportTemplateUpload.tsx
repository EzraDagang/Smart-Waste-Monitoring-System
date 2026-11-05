import type {UploadProps} from '../../types/report';

const ReportTemplateUpload = (props: UploadProps) => (
    <section className="dashboard-card reports-upload">
        <h2 className="reports-section-title">Upload a template version</h2>
        <p>Mock upload only. The file is not read, processed, or saved. Added entries reset on reload.</p>
        <label className="form-group reports-field">DOCX template
            <input className="form-input reports-file" type="file" accept=".docx" disabled={props.pending}
                   onChange={event => props.onFileChange(event.target.files?.[0] ?? null)} />
        </label>
        <label className="form-group reports-field">Template name
            <input className="form-input" value={props.name} disabled={props.pending}
                onChange={event => props.onNameChange(event.target.value)} />
        </label>
        <button className="btn-action btn-approve reports-primary" type="button" disabled={props.pending} onClick={props.onUpload}>
            {props.pending ? 'Adding…' : 'Add mock template'}
        </button>
        {props.error && <p className="reports-feedback reports-error" role="alert">{props.error}</p>}
    </section>
);

export default ReportTemplateUpload;

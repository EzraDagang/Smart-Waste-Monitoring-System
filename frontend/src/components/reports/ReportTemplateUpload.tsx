import type {UploadProps} from '../../types/report';

const ReportTemplateUpload = (props: UploadProps) => (
    <section className="dashboard-card reports-upload">
        <h2 className="reports-section-title">Update Annual Report Template</h2>
        <p>Upload a revised DOCX up to 10 MB. Once validated, it becomes the default Annual Report template for all staff.</p>
        <label className="form-group reports-field">DOCX template
            <input className="form-input reports-file" type="file" accept=".docx" disabled={props.pending}
                   onChange={event => props.onFileChange(event.target.files?.[0] ?? null)} />
        </label>
        <button className="btn-action btn-approve reports-primary" type="button" disabled={props.pending} onClick={props.onUpload}>
            {props.pending ? 'Updating…' : 'Upload new default version'}
        </button>
        {props.error && <p className="reports-feedback reports-error" role="alert">{props.error}</p>}
    </section>
);

export default ReportTemplateUpload;

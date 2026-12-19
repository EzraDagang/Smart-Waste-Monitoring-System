import type {CaptionProps} from '../../types/report';

const GraphCaptionEditor = (props: CaptionProps) => (
    <section className="reports-captions">
        <h2 className="reports-section-title">Graph captions</h2>
        {props.graphs.length === 0 && <p>Caption fields appear when the Annual Report template loads.</p>}
        {props.graphs.map(graph => (
            <label className="form-group reports-field" key={graph.id}>{graph.label}
                <textarea className="form-input" disabled={props.disabled}
                    maxLength={props.maxLength} value={props.captions[graph.id] ?? ''}
                    onChange={event => props.onCaptionChange(graph.id, event.target.value)} />
                <span className="reports-character-count">{props.captions[graph.id]?.length ?? 0} / {props.maxLength} characters</span>
            </label>
        ))}
    </section>
);

export default GraphCaptionEditor;

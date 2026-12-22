import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PERMISSIONS } from '../../constants/permissions';
import { useAuth } from '../../context/AuthContext';
import { getAllData } from '../../services/dataManagementService';
import type { Analysis, Evidence, EditScope, FilterEdit } from '../../types/assistant';
import { tools } from '../../types/assistant';
import { amount, label, timestamp } from './format';

interface RecordRow {
    id: string;
    date: string;
    main_collection_area: string | null;
    data_resource: string;
    main_disposal_method: string | null;
}

function CurrentRecords({ evidence }: { evidence: Evidence }) {
    const { user, permissions } = useAuth();
    const [page, setPage] = useState(1);
    const { filters, period, targetPeriod, latest } = evidence;
    const criteria = [
        { field: 'date', operator: '>=', value: targetPeriod?.startDate ?? period.startDate },
        { field: 'date', operator: '<=', value: latest?.date ?? period.endDate },
        { field: 'main_collection_area', operator: '=', value: filters.collectionArea ?? '' },
        { field: 'main_disposal_method', operator: '=', value: filters.disposalMethod ?? '' },
        { field: 'data_resource', operator: '=', value: filters.dataResource ?? '' },
    ].filter(item => item.value);
    const records = useQuery<{ data: RecordRow[]; total: number }>({
        queryKey: ['assistant-records', user?.id, criteria, page],
        queryFn: () => getAllData(page, 10, criteria),
        gcTime: 0, retry: false,
    });
    if (records.isPending) return <p role="status">Loading records…</p>;
    if (records.isError) return <p role="alert">Could not load records. <button className="wa-link" onClick={() => void records.refetch()}>Retry</button></p>;
    const { total, data } = records.data;
    const review = permissions.includes(PERMISSIONS.SUBMISSION_REVIEW);
    return <div className="wa-records">
        <p>{total} current approved submissions in this scope, before grouping or threshold checks. Records may have changed since this answer.</p>
        {data.length > 0 && <div className="wa-scroll" tabIndex={0}>
            <table aria-label="Current approved submissions"><thead><tr>
                <th>Date</th><th>Collection area</th><th>Data source</th><th>Disposal method</th>{review && <th>Record</th>}
            </tr></thead><tbody>{data.map(row => <tr key={row.id}>
                <td>{row.date}</td><td>{row.main_collection_area ?? 'Unassigned'}</td>
                <td>{row.data_resource}</td><td>{row.main_disposal_method ?? 'Unassigned'}</td>
                {review && <td><Link to={'/approve/' + encodeURIComponent(row.id)} target="_blank" rel="noopener">Open</Link></td>}
            </tr>)}</tbody></table>
        </div>}
        {(page > 1 || total > 10) && <div className="wa-actions">
            <button className="wa-link" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page}</span>
            <button className="wa-link" disabled={page * 10 >= total} onClick={() => setPage(page + 1)}>Next</button>
        </div>}
    </div>;
}

const metricNames: Record<string, string> = {
    wasteToLandfill: 'Waste sent to landfill', wasteComposted: 'Waste composted and recycled',
    wetWaste: 'Wet waste mix', dryWaste: 'Dry landscape waste', foodWaste: 'Food waste',
    foodWasteOpenAir: 'Open-air food waste compost', foodWasteAnaerobic: 'Anaerobic food waste',
    textileWaste: 'Textile waste recycled/reused', greenWaste: 'Green waste compost',
    recyclables: 'Waste/material separated and collected',
};

function ScopeDetails({ evidence, title }: { evidence: Evidence; title: string }) {
    const { permissions } = useAuth();
    const [records, setRecords] = useState(false);
    const { filters, period, aggregation, coverage, metric, metrics, metricKey } = evidence;
    const categories = metrics ?? [metric ?? metricKey ?? ''];
    const method = typeof aggregation === 'object' ? aggregation.method + (aggregation.per ? ' per ' + label(aggregation.per).toLowerCase() : '')
        : aggregation ?? (metrics ? 'sum by category' : 'individual submissions');
    return <section>
        <h4>{title}</h4>
        <dl>
            <dt>Metric</dt><dd>{categories.map(key => metricNames[key] ?? label(key)).join(', ')}</dd>
            <dt>Period</dt><dd>{period.startDate} to {period.endDate} · {period.timeZone}</dd>
            {evidence.targetPeriod && <><dt>KPI period</dt><dd>{evidence.targetPeriod.startDate} to {evidence.targetPeriod.endDate}</dd></>}
            <dt>Collection area</dt><dd>{filters.collectionArea || 'All areas'}</dd>
            <dt>Data source</dt><dd>{filters.dataResource || 'All sources'}</dd>
            <dt>Disposal method</dt><dd>{filters.disposalMethod || 'All methods'}</dd>
            <dt>Aggregation</dt><dd>{label(method)} ({evidence.unit})</dd>
            <dt>Supporting records</dt><dd>{evidence.recordCount} · {evidence.submissionStatus}</dd>
            {coverage && <><dt>Observed months</dt><dd>{coverage.observedMonths.length} of {coverage.requestedMonthCount}
                {coverage.observedMonths.length > 0 && ' · ' + coverage.observedMonths.join(', ')}</dd></>}
            <dt>Retrieved</dt><dd>{timestamp(evidence.fetchedAt)}</dd>
        </dl>
        {permissions.includes(PERMISSIONS.DATA_MANAGEMENT) && (!evidence.targetPeriod || evidence.latest) && <>
            <button className="wa-link" aria-expanded={records} onClick={() => setRecords(!records)}>
                {records ? 'Hide supporting records' : 'View supporting records'}</button>
            {records && <CurrentRecords evidence={evidence}/>}
        </>}
    </section>;
}

function ScopeFields({ title, prefix, evidence, datesOnly }: {
    title: string; prefix: string; evidence: Evidence; datesOnly: boolean;
}) {
    const { period, filters, metric } = evidence;
    return <fieldset><legend>{title}</legend>
        <label>Start date<input name={prefix + 'startDate'} type="date" defaultValue={period.startDate} required/></label>
        <label>End date<input name={prefix + 'endDate'} type="date" defaultValue={period.endDate} required/></label>
        {!datesOnly && <>
            {metric && <label>Waste category<select name={prefix + 'metric'} defaultValue={metric}>
                {Object.entries(metricNames).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
            </select></label>}
            <label>Collection area<input name={prefix + 'collectionArea'} defaultValue={filters.collectionArea ?? ''}
                placeholder="All areas" maxLength={200}/></label>
            <label>Data source<select name={prefix + 'dataResource'} defaultValue={filters.dataResource ?? ''}>
                <option value="">All sources</option><option>Form Submission</option><option>Manual Entry</option><option>Batch Upload</option>
            </select></label>
            <label>Disposal method<select name={prefix + 'disposalMethod'} defaultValue={filters.disposalMethod ?? ''}>
                <option value="">All methods</option><option>Landfill</option><option>Recycling</option>
                <option>Composting</option><option>Anaerobic Digestion</option>
            </select></label>
        </>}
    </fieldset>;
}

function readScope(form: FormData, prefix = ''): EditScope {
    const value = (key: string) => String(form.get(prefix + key) ?? '').trim();
    const result: EditScope = { period: { kind: 'range', startDate: value('startDate'), endDate: value('endDate') } };
    for (const key of ['metric', 'collectionArea', 'dataResource', 'disposalMethod'] as const) {
        if (value(key)) result[key] = value(key);
    }
    return result;
}

export default function AnalysisDetails({ analysis, index, rerun, disabled }: {
    analysis: Analysis; index: number; rerun: (edit: FilterEdit) => void; disabled: boolean;
}) {
    const [editing, setEditing] = useState(false);
    const [calculationsOpen, setCalculationsOpen] = useState(false);
    const [error, setError] = useState('');
    const { result, calculationDetails, name, args } = analysis;
    const baseline = 'baseline' in result ? result.baseline : undefined;
    const scope = 'comparison' in result ? result.comparison : result;
    return <div className="wa-details">
        <details><summary>Analysis details</summary>
            {baseline && <ScopeDetails title="Baseline" evidence={baseline}/>}
            <ScopeDetails title={baseline ? 'Comparison' : tools[name]} evidence={scope}/>
            <details><summary>Interpreted parameters</summary><pre>{JSON.stringify(args, null, 2)}</pre></details>
        </details>
        {!!calculationDetails.length && <details onToggle={event => setCalculationsOpen(event.currentTarget.open)}>
            <summary>View calculation</summary>
            {calculationsOpen && <div className="wa-scroll" tabIndex={0}>
                <table aria-label="Calculation details"><thead><tr><th>Measure</th><th>Formula</th><th>Inputs</th><th>Result</th></tr></thead>
                    <tbody>{calculationDetails.map((item, i) => <tr key={i}><td>{item.label}</td><td>{item.formula}</td>
                        <td>{Object.entries(item.inputs).map(([key, number]) =>
                            <div key={key}>{key} = {number ?? 'unavailable'}</div>)}</td>
                        <td>{amount(item.result, item.unit)}</td></tr>)}</tbody>
                </table>
            </div>}
        </details>}
        <button className="wa-link" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            {editing ? 'Cancel edits' : 'Edit filters'}</button>
        {editing && <form onSubmit={event => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const edit: FilterEdit = { index, scope: readScope(data) };
            if (baseline) edit.baseline = readScope(data, 'base-');
            if ([edit.scope, edit.baseline].some(part => part && part.period.endDate < part.period.startDate)) {
                setError('End dates must be on or after start dates.');
                return;
            }
            setError('');
            rerun(edit);
        }}>
            <p>Run this analysis with fixed dates and current records. The original answer stays in the conversation.</p>
            {baseline && <ScopeFields prefix="base-" title="Baseline" evidence={baseline} datesOnly={result.applyTo === 'percentageChange'}/>}
            <ScopeFields prefix="" title={baseline ? 'Comparison' : 'Filters'} evidence={scope} datesOnly={name === 'getKpiPerformance'}/>
            {error && <p role="alert">{error}</p>}
            <button className="wa-primary" disabled={disabled}>Run with edited filters</button>
        </form>}
    </div>;
}

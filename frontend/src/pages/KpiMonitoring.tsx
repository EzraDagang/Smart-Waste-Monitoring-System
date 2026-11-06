import { useCallback, useEffect, useState } from 'react';
import { KpiCard } from '../components/kpi/KpiCard';
import { KpiChart } from '../components/kpi/KpiChart';
import { KpiModal } from '../components/kpi/KpiModal';
import { kpiService } from '../services/kpiService';
import { useColumnConfig } from '../hooks/useColumnConfig';
import type { CreateKpiInput, KpiTarget } from '../types/kpi';
import '../styles/kpi.css';

function exportReport(targets: KpiTarget[]) {
  const rows = [
    ['Title', 'Category', 'Current Value', 'Target Value', 'Unit', 'Status', 'Start Date', 'End Date'],
    ...targets.map(target => [target.title, target.category, target.currentValue, target.targetValue, target.unit, target.status, target.startDate, target.endDate]),
  ];
  const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'umzwc-kpi-report.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function KpiMonitoring() {
  const [targets, setTargets] = useState<KpiTarget[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [editing, setEditing] = useState<KpiTarget | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<KpiTarget | null>(null);
  const { data: columnConfig, isLoading: columnsLoading } = useColumnConfig();
  const numericColumns = columnConfig.filter(column => column.formattedType === 'number' && column.isPublic);
  const categories = [...new Set(targets.map(target => target.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const activeCategory = categories.includes(selectedCategory) ? selectedCategory : '';
  const visibleTargets = activeCategory ? targets.filter(target => target.category.trim() === activeCategory) : targets;

  const refresh = useCallback(async () => {
    const data = await kpiService.getKpiTargets();
    setTargets(data);
    setSelectedCategory(previous => data.some(target => target.category.trim() === previous) ? previous : '');
    setSelectedId(previous => data.some(target => target.id === previous) ? previous : data[0]?.id ?? '');
  }, []);

  useEffect(() => {
    let active = true;
    kpiService.getKpiTargets().then(data => {
      if (!active) return;
      setTargets(data);
      setSelectedId(data[0]?.id ?? '');
    }).catch(() => { if (active) setError('Could not load KPI targets. Please refresh the page.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const save = async (data: CreateKpiInput) => {
    setModalError(null);
    setSaving(true);
    try {
      const result = editing
        ? await kpiService.updateKpiTarget(editing.id, data)
        : await kpiService.createKpiTarget(data);
      await refresh();
      setSelectedCategory(result.category.trim());
      setSelectedId(result.id);
      setEditing(undefined);
      setError(null);
    } catch (cause) {
      setModalError(cause instanceof Error ? cause.message : 'Could not save KPI target.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      await kpiService.deleteKpiTarget(deleting.id);
      await refresh();
      setDeleting(null);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete KPI target.');
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="kpi-page dashboard-card">
      <header className="kpi-page-header">
        <div><h1 className="green-header">KPI Monitoring</h1><p className="kpi-muted">Track UMZWC waste management targets and outcomes.</p></div>
        <div className="kpi-actions">
          <button type="button" className="btn-action" disabled={!visibleTargets.length || loading} onClick={() => exportReport(visibleTargets)}>Export Report</button>
          <button type="button" className="btn-action btn-approve" disabled={columnsLoading} onClick={() => { setModalError(null); setEditing(null); }}>Add New KPI Target</button>
        </div>
      </header>
      <div className="kpi-category-filter">
        <label htmlFor="kpi-category-filter">Filter by category</label>
        <select id="kpi-category-filter" className="kpi-input" value={activeCategory} onChange={event => {
          const category = event.target.value;
          setSelectedCategory(category);
          setSelectedId(category ? targets.find(target => target.category.trim() === category)?.id ?? '' : targets[0]?.id ?? '');
        }}>
          <option value="">All categories</option>
          {categories.map(category => <option key={category} value={category}>{category}</option>)}
        </select>
      </div>
      {error && <div role="alert" className="kpi-alert">{error}</div>}
      {loading ? <p role="status">Loading KPI targets…</p> : targets.length === 0 ? (
        <div className="kpi-panel kpi-empty"><h2>No KPI targets yet</h2><p className="kpi-muted">Add a target to start tracking progress.</p><button type="button" className="btn-action btn-approve" disabled={columnsLoading} onClick={() => { setModalError(null); setEditing(null); }}>Add New KPI Target</button></div>
      ) : <>
        <div className="kpi-card-grid">
          {visibleTargets.map(target => <KpiCard key={target.id} target={target} onSelect={() => setSelectedId(target.id)} />)}
        </div>
        <KpiChart targets={visibleTargets} selectedId={selectedId} onSelect={setSelectedId} />
        <section className="kpi-panel" aria-label="Configured KPI targets">
          <div className="kpi-table-header"><h2>Configured KPI Targets</h2></div>
          <div className="kpi-table-scroll">
            <table className="kpi-table">
              <thead><tr><th scope="col">Title</th><th scope="col">Category</th><th scope="col">Progress</th><th scope="col">Dates</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>{visibleTargets.map(target => <tr key={target.id}>
                <th scope="row">{target.title}</th><td>{target.category}</td>
                <td>{target.currentValue.toLocaleString()} / {target.targetValue.toLocaleString()} {target.unit}<div className="kpi-muted">{target.aggregation === 'count' ? 'Approved submissions' : `${target.aggregation} of ${columnConfig.find(column => column.key === target.metricKey)?.label ?? target.metricKey}`}</div></td>
                <td>{target.startDate} – {target.endDate}</td>
                <td><span className={`status-badge ${target.status === 'Behind' ? 'status-badge--warning' : 'status-badge--success'}`}>{target.status}</span></td>
                <td><div className="kpi-actions"><button type="button" className="btn-action" onClick={() => { setModalError(null); setEditing(target); }} aria-label={`Edit ${target.title}`}>Edit</button><button type="button" className="btn-action btn-reject" onClick={() => setDeleting(target)} aria-label={`Delete ${target.title}`}>Delete</button></div></td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>
      </>}
      {editing !== undefined && <KpiModal key={editing?.id ?? 'new'} target={editing} targets={targets} categories={categories} columns={numericColumns} saving={saving} error={modalError} onClose={() => setEditing(undefined)} onSave={save} />}
      {deleting && <div className="kpi-modal-layer" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setDeleting(null); }}>
        <div className="kpi-modal-dialog"><div className="kpi-modal-content" role="alertdialog" aria-modal="true" aria-labelledby="kpi-delete-title" aria-describedby="kpi-delete-description">
          <div className="kpi-modal-header"><h2 id="kpi-delete-title">Delete KPI Target?</h2></div>
          <div className="kpi-modal-body" id="kpi-delete-description">Delete “{deleting.title}”? This permanently removes the target and cannot be undone.</div>
          <div className="kpi-modal-footer"><button type="button" className="btn-action" disabled={saving} onClick={() => setDeleting(null)}>Cancel</button><button type="button" className="btn-action btn-reject" disabled={saving} onClick={() => void remove()}>{saving ? 'Deleting…' : 'Delete Target'}</button></div>
        </div></div>
      </div>}
    </div>
  );
}

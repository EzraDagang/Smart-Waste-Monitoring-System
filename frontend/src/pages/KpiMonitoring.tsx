import { useCallback, useEffect, useState } from 'react';
import { KpiCard } from '../components/kpi/KpiCard';
import { KpiChart } from '../components/kpi/KpiChart';
import { KpiTargetForm } from '../components/kpi/KpiTargetForm';
import ActionButton from '../components/ActionButton';
import { kpiService } from '../services/kpiService';
import { useColumnConfig } from '../hooks/useColumnConfig';
import { useCollectionPoints } from '../hooks/useCollectionPoint.ts';
import { CollectionPointUtil } from '../utils/collectionPointsUtil.ts';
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
  const [editing, setEditing] = useState<KpiTarget | null | undefined>(undefined);
  const { data: columnConfig, isLoading: columnsLoading } = useColumnConfig();
  const collectionPoints = useCollectionPoints();
  const collectionPointName = (id: number | null) =>
    id == null ? 'All collection points' : CollectionPointUtil.getDisplayNameById(collectionPoints.allPoints, String(id)) || String(id);
  const numericColumns = columnConfig.filter(column => column.formattedType === 'number');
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
    setSaving(true);
    try {
      const result = editing
        ? await kpiService.updateKpiTarget(editing.id, data)
        : await kpiService.createKpiTarget(data);
      await refresh();
      setSelectedId(result.id);
      setEditing(undefined);
      setError(null);
      return true;
    } finally {
      setSaving(false);
    }
  };

  const remove = async (target: KpiTarget) => {
    await kpiService.deleteKpiTarget(target.id);
    setError(null);
    await refresh();
  };

  return (
    <div className="kpi-page dashboard-card">
      <header className="kpi-page-header">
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
        <div className="kpi-actions">
          <ActionButton disabled={!visibleTargets.length || loading} actionName="Export KPI report" action={() => exportReport(visibleTargets)}>Export Report</ActionButton>
          <ActionButton actionType="approve" disabled={columnsLoading} action={() => setEditing(null)}>Add New KPI Target</ActionButton>
        </div>
      </header>
      {error && <div role="alert" className="kpi-alert">{error}</div>}
      {loading ? <p role="status">Loading KPI targets…</p> : targets.length === 0 ? (
        <div className="kpi-panel kpi-empty"><h2>No KPI targets yet</h2><p className="kpi-muted">Add a target to start tracking progress.</p><ActionButton actionType="approve" disabled={columnsLoading} action={() => setEditing(null)}>Add New KPI Target</ActionButton></div>
      ) : <>
        <div className="kpi-card-grid">
          {visibleTargets.map(target => <KpiCard key={target.id} target={target} onSelect={() => setSelectedId(target.id)} />)}
        </div>
        <KpiChart targets={visibleTargets} selectedId={selectedId} onSelect={setSelectedId} />
        <section className="kpi-panel" aria-label="Configured KPI targets">
          <div className="kpi-table-header"><h2>Configured KPI Targets</h2></div>
          <div className="kpi-table-scroll">
            <table className="kpi-table">
              <thead><tr><th scope="col">Title</th><th scope="col">Category</th><th scope="col">Collection point</th><th scope="col">Progress</th><th scope="col">Dates</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>{visibleTargets.map(target => <tr key={target.id}>
                <th scope="row">{target.title}</th><td>{target.category}</td><td>{collectionPointName(target.collectionPointId)}</td>
                <td>{target.currentValue.toLocaleString()} / {target.targetValue.toLocaleString()} {target.unit}<div className="kpi-muted">{target.aggregation === 'count' ? 'Approved Submissions' : `${target.aggregation.charAt(0).toUpperCase()}${target.aggregation.slice(1)} of ${columnConfig.find(column => column.key === target.metricKey)?.label ?? target.metricKey}`}</div></td>
                <td>{target.startDate} – {target.endDate}</td>
                <td><span className={`status-badge ${target.status === 'Behind' ? 'status-badge--warning' : 'status-badge--success'}`}>{target.status}</span></td>
                <td><div className="kpi-actions"><ActionButton ariaLabel={`Edit ${target.title}`} action={() => setEditing(target)}>Edit</ActionButton><ActionButton countdownSeconds={3} ariaLabel={`Delete ${target.title}`} actionType="reject" actionName={`Delete ${target.title}`} confirmationMessage={`Delete “${target.title}”? This permanently removes the target and cannot be undone.`} showSuccess action={() => remove(target)}>Delete</ActionButton></div></td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>
      </>}
      {editing !== undefined && <KpiTargetForm key={editing?.id ?? 'new'} target={editing} targets={targets} categories={categories} columns={numericColumns} saving={saving} onClose={() => setEditing(undefined)} onSave={save} />}
    </div>
  );
}

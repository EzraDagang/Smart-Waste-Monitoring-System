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
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');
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
  const isArchivedTab = activeTab === 'archived';
  const tabTargets = targets.filter(target => target.archived === isArchivedTab);
  const categories = [...new Set(tabTargets.map(target => target.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const activeCategory = categories.includes(selectedCategory) ? selectedCategory : '';
  const visibleTargets = activeCategory ? tabTargets.filter(target => target.category.trim() === activeCategory) : tabTargets;
  const chartSelectedId = visibleTargets.some(target => target.id === selectedId) ? selectedId : visibleTargets[0]?.id ?? '';

  const refresh = useCallback(async () => {
    const data = await kpiService.getKpiTargets();
    setTargets(data);
  }, []);

  useEffect(() => {
    let active = true;
    kpiService.getKpiTargets().then(data => {
      if (!active) return;
      setTargets(data);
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

  const setArchived = async (target: KpiTarget, archived: boolean) => {
    await kpiService.setKpiTargetArchived(target.id, archived);
    setError(null);
    await refresh();
  };

  return (
    <div className="kpi-page dashboard-card">
      <div className="kpi-tabs" role="group" aria-label="KPI target views">
        <button type="button" aria-pressed={!isArchivedTab} onClick={() => setActiveTab('active')}>Active</button>
        <button type="button" aria-pressed={isArchivedTab} onClick={() => setActiveTab('archived')}>Archived</button>
      </div>
      <header className="kpi-page-header">
        <div className="kpi-category-filter">
          <label htmlFor="kpi-category-filter">Filter by category</label>
          <select id="kpi-category-filter" className="kpi-input" value={activeCategory} onChange={event => {
            const category = event.target.value;
            setSelectedCategory(category);
            if (!isArchivedTab) setSelectedId('');
          }}>
            <option value="">All categories</option>
            {categories.map(category => <option key={category} value={category}>{category}</option>)}
          </select>
        </div>
        <div className="kpi-actions">
          <ActionButton disabled={!visibleTargets.length || loading} actionName="Export KPI report" action={() => exportReport(visibleTargets)}>Export Report</ActionButton>
          {!isArchivedTab && <ActionButton actionType="approve" disabled={columnsLoading} action={() => setEditing(null)}>Add New KPI Target</ActionButton>}
        </div>
      </header>
      {error && <div role="alert" className="kpi-alert">{error}</div>}
      {loading ? <p role="status">Loading KPI targets…</p> : tabTargets.length === 0 ? (
        <div className="kpi-panel kpi-empty">
          <h2>{isArchivedTab ? 'No archived KPI targets' : 'No active KPI targets'}</h2>
          <p className="kpi-muted">{isArchivedTab ? 'Targets you archive will appear here.' : 'Add a target to start tracking progress.'}</p>
        </div>
      ) : <>
        {!isArchivedTab && <>
        <div className="kpi-card-grid">
          {visibleTargets.map(target => <KpiCard key={target.id} target={target} onSelect={() => setSelectedId(target.id)} />)}
        </div>
        <KpiChart targets={visibleTargets} selectedId={chartSelectedId} onSelect={setSelectedId} />
        </>}
        <section className="kpi-panel" aria-labelledby="kpi-target-table-heading">
          <div className="kpi-table-header"><h2 id="kpi-target-table-heading">{isArchivedTab ? 'Archived KPI Targets' : 'Active KPI Targets'}</h2></div>
          <div className="kpi-table-scroll">
            <table className="kpi-table">
              <thead><tr><th scope="col">Title</th><th scope="col">Category</th><th scope="col">Collection point</th><th scope="col">Progress</th><th scope="col">Dates</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>{visibleTargets.map(target => <tr key={target.id}>
                <th scope="row">{target.title}</th><td>{target.category}</td><td>{collectionPointName(target.collectionPointId)}</td>
                <td>{target.currentValue.toLocaleString()} / {target.targetValue.toLocaleString()} {target.unit}<div className="kpi-muted">{target.aggregation === 'count' ? 'Approved Submissions' : `${target.aggregation.charAt(0).toUpperCase()}${target.aggregation.slice(1)} of ${columnConfig.find(column => column.key === target.metricKey)?.label ?? target.metricKey}`}</div></td>
                <td>{target.startDate} – {target.endDate}</td>
                <td><span className={`status-badge ${target.status === 'Behind' ? 'status-badge--warning' : 'status-badge--success'}`}>{target.status}</span></td>
                <td><div className="kpi-actions">
                  {!isArchivedTab && <ActionButton ariaLabel={`Edit ${target.title}`} action={() => setEditing(target)}>Edit</ActionButton>}
                  {isArchivedTab
                    ? <ActionButton ariaLabel={`Unarchive ${target.title}`} actionName={`Unarchive ${target.title}`} pendingLabel="Unarchiving…" showSuccess action={() => setArchived(target, false)}>Unarchive</ActionButton>
                    : <ActionButton ariaLabel={`Archive ${target.title}`} actionName={`Archive ${target.title}`} pendingLabel="Archiving…" showSuccess action={() => setArchived(target, true)}>Archive</ActionButton>}
                  <ActionButton countdownSeconds={3} ariaLabel={`Delete ${target.title}`} actionType="reject" actionName={`Delete ${target.title}`} confirmationMessage={`Delete “${target.title}”? This permanently removes the target and cannot be undone.`} showSuccess action={() => remove(target)}>Delete</ActionButton>
                </div></td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>
      </>}
      {editing !== undefined && <KpiTargetForm key={editing?.id ?? 'new'} target={editing} targets={targets} categories={categories} columns={numericColumns} saving={saving} onClose={() => setEditing(undefined)} onSave={save} />}
    </div>
  );
}

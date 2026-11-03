import { useId, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { KpiTarget } from '../../types/kpi';

function downloadCsv(target: KpiTarget) {
  const escape = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
  const rows = [['Date', 'Actual', 'Target'], ...target.historyData.map(point => [point.date, point.value, point.target])];
  const csv = rows.map(row => row.map(escape).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `kpi-${target.id}-chart.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function KpiChart({ targets, selectedId, onSelect }: {
  targets: KpiTarget[]; selectedId: string; onSelect: (id: string) => void;
}) {
  const selectId = useId();
  const [period, setPeriod] = useState<'all' | 'recent'>('all');
  const selected = targets.find(target => target.id === selectedId) ?? targets[0];
  if (!selected) return null;
  const history = period === 'recent' ? selected.historyData.slice(-3) : selected.historyData;

  return (
    <section className="kpi-panel kpi-chart-card" aria-label="KPI progress chart">
      <div className="kpi-panel-body">
        <div className="kpi-chart-controls">
          <h2>Historical progress</h2>
          <div>
            <label htmlFor={selectId} className="kpi-sr-only">Select KPI</label>
            <select id={selectId} className="kpi-input" value={selected.id} onChange={event => onSelect(event.target.value)}>
              {targets.map(target => <option key={target.id} value={target.id}>{target.title}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${selectId}-period`} className="kpi-sr-only">Chart time range</label>
            <select id={`${selectId}-period`} className="kpi-input" value={period} onChange={event => setPeriod(event.target.value as 'all' | 'recent')}>
              <option value="all">All history</option><option value="recent">Last 3 points</option>
            </select>
          </div>
          <div>
            <button type="button" className="btn-action" disabled={!history.length} onClick={() => downloadCsv(selected)}>Export Chart</button>
          </div>
        </div>
        {history.length ? (
          <div className="kpi-chart-area" role="img" aria-label={`Actual versus planned ${selected.unit} for ${selected.title}`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history} margin={{ top: 12, right: 20, left: 12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tickFormatter={(date: string) => date.slice(5)} />
                <YAxis width={60} />
                <Tooltip isAnimationActive={false} formatter={(value, name) => [`${Number(value).toLocaleString()} ${selected.unit}`, name]} />
                <Legend />
                <Line type="monotone" dataKey="value" name="Actual" stroke="#16a34a" strokeWidth={3} animationDuration={200} />
                <Line type="monotone" dataKey="target" name="Target" stroke="#64748b" strokeDasharray="5 5" strokeWidth={2} animationDuration={200} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="kpi-muted">No historical observations yet for this KPI.</p>}
      </div>
    </section>
  );
}

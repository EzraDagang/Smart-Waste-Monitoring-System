import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { saveAs } from 'file-saver';
import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import ActionButton from '../ActionButton';
import type { KpiTarget } from '../../types/kpi';

function downloadCsv(target: KpiTarget) {
  const escape = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
  const rows = [['Date', 'Actual', 'Target'], ...target.historyData.map(point => [point.date, point.value ?? '', point.target])];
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
  const [period, setPeriod] = useState<'all' | '10' | '50' | '100'>('all');
  const scrollRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const selected = targets.find(target => target.id === selectedId) ?? targets[0];
  const history = selected?.historyData ?? [];
  const latestObservedIndex = history.findLastIndex(point => point.value !== undefined);
  const chartData = history.slice(0, latestObservedIndex + 1);
  const hasHistory = chartData.length > 0;
  const visiblePoints = period === 'all' ? chartData.length : Number(period);
  const chartWidth = Math.max(1, Math.round(period === 'all' ? viewportWidth : Math.max(viewportWidth, viewportWidth * chartData.length / visiblePoints)));
  const pointWidth = period === 'all' ? 0 : viewportWidth / visiblePoints;

  const downloadPng = async () => {
    const element = scrollRef.current;
    if (!element) throw new Error('The chart is not available to export.');
    const dataUrl = await toPng(element, {
      backgroundColor: '#ffffff',
      width: element.clientWidth,
      height: element.clientHeight,
      style: { overflow: 'hidden' },
    });
    saveAs(dataUrl, `kpi-${selected?.id ?? 'chart'}-chart.png`);
  };

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setViewportWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasHistory]);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollLeft = 0;
  }, [period, selected?.id, chartData.length]);

  if (!selected) return null;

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
             <label htmlFor={`${selectId}-period`} className="kpi-sr-only">Points visible at once</label>
             <select id={`${selectId}-period`} className="kpi-input" value={period} onChange={event => setPeriod(event.target.value as typeof period)}>
               <option value="all">All history</option><option value="10">10 points at once</option><option value="50">50 points at once</option><option value="100">100 points at once</option>
            </select>
          </div>
          <div>
             <ActionButton disabled={!hasHistory} actionName="Export chart data" action={() => downloadCsv(selected)}>Export Data</ActionButton>
             <ActionButton disabled={!hasHistory} actionName="Export chart PNG" action={downloadPng}>Export PNG</ActionButton>
          </div>
        </div>
        {hasHistory ? (
          <div className="kpi-chart-scroll" ref={scrollRef} tabIndex={0} aria-label={`Scrollable progress chart for ${selected.title}`}>
           <div className="kpi-chart-area" style={{ width: chartWidth }} role="img" aria-label={`Actual versus planned ${selected.unit} for ${selected.title}`}>
               <LineChart width={chartWidth} height={320} data={chartData} margin={{ top: 12, right: 20, left: 12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" />
                 <XAxis dataKey="date" interval={pointWidth ? Math.max(0, Math.ceil(72 / pointWidth) - 1) : 'preserveEnd'} tickFormatter={(date: string) => date.slice(5)} />
                <YAxis width={60} />
                <Tooltip isAnimationActive={false} formatter={(value, name) => [`${Number(value).toLocaleString()} ${selected.unit}`, name]} />
                <Legend />
                  <Line type="monotone" dataKey="target" name="Target" stroke="#64748b" strokeDasharray="5 5" strokeWidth={1.5} dot={false} activeDot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="value" name="Actual" stroke="#16a34a" strokeWidth={3} connectNulls isAnimationActive={false} />
              </LineChart>
           </div>
          </div>
        ) : <p className="kpi-muted">No historical observations yet for this KPI.</p>}
      </div>
    </section>
  );
}

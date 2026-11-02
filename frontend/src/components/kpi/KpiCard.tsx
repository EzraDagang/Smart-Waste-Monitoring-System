import type { KpiTarget } from '../../types/kpi';

const statusClass: Record<KpiTarget['status'], string> = {
  'On Track': 'status-badge--success', Behind: 'status-badge--warning', Achieved: 'status-badge--success',
};
const progressClass: Record<KpiTarget['status'], string> = {
  'On Track': 'on-track', Behind: 'behind', Achieved: 'achieved',
};

export function KpiCard({ target, onSelect }: { target: KpiTarget; onSelect: () => void }) {
  const percentage = Math.min(100, Math.max(0, target.currentValue / target.targetValue * 100));
  return (
    <button type="button" onClick={onSelect} className="kpi-panel kpi-card" aria-label={`View progress for ${target.title}`}>
      <div className="kpi-card-content">
        <div className="kpi-card-badges">
          <span className="kpi-badge kpi-badge-category">{target.category}</span>
          <span className={`status-badge ${statusClass[target.status]}`}>{target.status}</span>
        </div>
        <h3 className="kpi-card-title">{target.title}</h3>
        <p className="kpi-card-value"><strong>{target.currentValue.toLocaleString()}</strong> / {target.targetValue.toLocaleString()} {target.unit}</p>
        <div className="kpi-progress" role="progressbar" aria-label={`${target.title} progress`} aria-valuenow={Math.round(percentage)} aria-valuemin={0} aria-valuemax={100}>
          <div className={`kpi-progress-fill kpi-progress-${progressClass[target.status]}`} style={{ width: `${percentage}%` }} />
        </div>
        <small className="kpi-muted">{Math.round(target.currentValue / target.targetValue * 100)}% of target</small>
      </div>
    </button>
  );
}

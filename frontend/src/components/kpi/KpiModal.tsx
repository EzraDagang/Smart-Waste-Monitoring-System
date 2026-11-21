import { useEffect, useId, useState } from 'react';
import ActionButton from '../ActionButton';
import type { CreateKpiInput, KpiTarget } from '../../types/kpi';
import type { FieldConfig } from '../../types/FieldConfig';

const blank: CreateKpiInput = {
  title: '', targetValue: 0, unit: 'kg', startDate: '', endDate: '', category: '',
  metricKey: '', aggregation: 'sum', collectionArea: '', disposalMethod: '',
};

export function KpiModal({ target, targets, categories, columns, onClose, onSave, saving, error }: {
  target: KpiTarget | null;
  targets: KpiTarget[];
  categories: string[];
  columns: FieldConfig[];
  onClose: () => void;
  onSave: (data: CreateKpiInput) => Promise<boolean>;
  saving: boolean;
  error: string | null;
}) {
  const id = useId();
  const [form, setForm] = useState<CreateKpiInput>(() => target ? {
    title: target.title, targetValue: target.targetValue, unit: target.unit,
    startDate: target.startDate, endDate: target.endDate, category: target.category,
    metricKey: target.metricKey, aggregation: target.aggregation,
    collectionArea: target.collectionArea, disposalMethod: target.disposalMethod,
  } : { ...blank });
  const [touched, setTouched] = useState(false);
  const [newCategory, setNewCategory] = useState(() => !target || !categories.includes(target.category.trim()));
  const duplicateTitle = !!form.title.trim() && targets.some(existing =>
    existing.id !== target?.id && existing.title.trim().toLocaleLowerCase() === form.title.trim().toLocaleLowerCase());
  const validMetric = form.metricKey === 'submissions' || columns.some(column => column.key === form.metricKey);
  const invalid = !form.title.trim() || duplicateTitle || !form.category.trim() || !form.unit.trim() || !validMetric ||
    (form.metricKey === 'submissions' ? form.aggregation !== 'count' : form.aggregation === 'count') ||
    !Number.isSafeInteger(form.targetValue) || form.targetValue <= 0 ||
    !form.startDate || !form.endDate || form.endDate < form.startDate;


  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose, saving]);

  const set = <K extends keyof CreateKpiInput>(key: K, value: CreateKpiInput[K]) =>
    setForm(previous => ({ ...previous, [key]: value }));

  return (
    <div className="kpi-modal-layer" role="presentation" onMouseDown={event => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <div className="kpi-modal-dialog">
        <div className="kpi-modal-content" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
          <form onSubmit={event => event.preventDefault()} noValidate>
            <div className="kpi-modal-header">
              <h2 id={`${id}-title`}>{target ? 'Edit KPI Target' : 'Create KPI Target'}</h2>
              <ActionButton className="kpi-close" ariaLabel="Close" disabled={saving} action={onClose}>×</ActionButton>
            </div>
            <div className="kpi-modal-body">
              {error && <div className="kpi-alert" role="alert">{error}</div>}
              <div className="kpi-field">
                <label htmlFor={`${id}-name`}>Title</label>
                <input id={`${id}-name`} autoFocus className={`kpi-input ${touched && (!form.title.trim() || duplicateTitle) ? 'kpi-invalid' : ''}`} value={form.title} onChange={event => set('title', event.target.value)} aria-invalid={touched && (!form.title.trim() || duplicateTitle)} aria-describedby={touched && (!form.title.trim() || duplicateTitle) ? `${id}-name-error` : undefined} required maxLength={120} />
                {touched && (!form.title.trim() || duplicateTitle) && <span id={`${id}-name-error`} className="kpi-error" role="alert">{duplicateTitle ? 'A KPI target with this title already exists. Choose a different title.' : 'Enter a title.'}</span>}
              </div>
              <div className="kpi-field">
                <label htmlFor={`${id}-metric`}>Submission metric</label>
                <select id={`${id}-metric`} className={`kpi-input ${touched && !validMetric ? 'kpi-invalid' : ''}`} value={form.metricKey} onChange={event => {
                  const metricKey = event.target.value;
                   setForm(previous => ({
                     ...previous,
                     metricKey,
                     aggregation: metricKey === 'submissions' ? 'count' : 'sum',
                     unit: metricKey === 'submissions' ? 'count' : (columns.find(column => column.key === metricKey)?.unit || 'kg'),
                   }));
                }}>
                  <option value="">Select a metric</option>
                  <option value="submissions">Number of approved submissions</option>
                  {columns.map(column => <option key={column.key} value={column.key}>{column.label}</option>)}
                </select>
                {touched && !validMetric && <span className="kpi-error">Select an available metric.</span>}
              </div>
              <div className="kpi-field">
                <label htmlFor={`${id}-aggregation`}>Aggregation rule</label>
                <select id={`${id}-aggregation`} className="kpi-input" value={form.aggregation} onChange={event => set('aggregation', event.target.value as CreateKpiInput['aggregation'])}>
                  {form.metricKey === 'submissions' ? <option value="count">Count submissions</option> : <>
                    <option value="sum">Sum values</option><option value="average">Average value</option>
                  </>}
                </select>
              </div>
              <div className="kpi-field-row kpi-target-row">
                <div className="kpi-field">
                  <label htmlFor={`${id}-target`}>Target value</label>
                  <input id={`${id}-target`} type="number" min="1" step="1" className={`kpi-input ${touched && (!Number.isSafeInteger(form.targetValue) || form.targetValue <= 0) ? 'kpi-invalid' : ''}`} value={form.targetValue || ''} onChange={event => set('targetValue', event.target.value === '' ? 0 : Number(event.target.value))} required />
                  {touched && (!Number.isSafeInteger(form.targetValue) || form.targetValue <= 0) && <span className="kpi-error">Enter a positive whole number.</span>}
                </div>
                <div className="kpi-field">
                  <label htmlFor={`${id}-unit`}>Unit</label>
                  <input id={`${id}-unit`} className="kpi-input" value={form.unit} onChange={event => set('unit', event.target.value)} readOnly={form.metricKey === 'submissions'} maxLength={20} />
                </div>
              </div>
              <div className="kpi-field">
                <label htmlFor={`${id}-category`}>Category / scope</label>
                <select id={`${id}-category`} className={`kpi-input ${touched && !form.category.trim() ? 'kpi-invalid' : ''}`} value={newCategory ? '' : form.category} onChange={event => {
                  setNewCategory(event.target.value === '');
                  set('category', event.target.value);
                }} aria-invalid={touched && !form.category.trim()}>
                  {categories.map(category => <option key={category} value={category}>{category}</option>)}
                  <option value="">Create new category…</option>
                </select>
                {newCategory && <input id={`${id}-new-category`} className={`kpi-input kpi-new-category ${touched && !form.category.trim() ? 'kpi-invalid' : ''}`} value={form.category} onChange={event => set('category', event.target.value)} aria-label="New category name" required maxLength={80} placeholder="New category name" />}
                {touched && !form.category.trim() && <span className="kpi-error">Enter a category or scope.</span>}
              </div>
              <div className="kpi-field-row kpi-date-row">
                <div className="kpi-field">
                  <label htmlFor={`${id}-area`}>Collection area (optional)</label>
                  <input id={`${id}-area`} className="kpi-input" value={form.collectionArea} onChange={event => set('collectionArea', event.target.value)} placeholder="All areas" />
                </div>
                <div className="kpi-field">
                  <label htmlFor={`${id}-method`}>Disposal method (optional)</label>
                  <select id={`${id}-method`} className="kpi-input" value={form.disposalMethod} onChange={event => set('disposalMethod', event.target.value)}>
                    <option value="">All methods</option>
                    <option value="Composting">Composting</option>
                    <option value="Anaerobic Digestion">Anaerobic Digestion</option>
                    <option value="Recycling">Recycling</option>
                    <option value="Landfill">Landfill</option>
                  </select>
                </div>
              </div>
              <div className="kpi-field-row kpi-date-row">
                <div className="kpi-field">
                  <label htmlFor={`${id}-start`}>Start date</label>
                  <input id={`${id}-start`} type="date" className={`kpi-input ${touched && !form.startDate ? 'kpi-invalid' : ''}`} value={form.startDate} onChange={event => set('startDate', event.target.value)} required />
                  {touched && !form.startDate && <span className="kpi-error">Select a start date.</span>}
                </div>
                <div className="kpi-field">
                  <label htmlFor={`${id}-end`}>End date</label>
                  <input id={`${id}-end`} type="date" min={form.startDate} className={`kpi-input ${touched && (!form.endDate || form.endDate < form.startDate) ? 'kpi-invalid' : ''}`} value={form.endDate} onChange={event => set('endDate', event.target.value)} required />
                  {touched && (!form.endDate || form.endDate < form.startDate) && <span className="kpi-error">End date must be on or after start date.</span>}
                </div>
              </div>
            </div>
            <div className="kpi-modal-footer">
              <ActionButton disabled={saving} action={onClose}>Cancel</ActionButton>
              <ActionButton type="submit" actionType="approve" disabled={saving} actionName={target ? 'Save KPI target' : 'Create KPI target'} showSuccess action={() => { setTouched(true); return invalid || saving ? false : onSave(form); }}>{saving ? 'Saving…' : target ? 'Save Changes' : 'Create Target'}</ActionButton>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useId, useState } from 'react';
import FormInput from '../form/FormInput.tsx';
import FormDropdown from '../form/FormDropdown.tsx';
import FormModal from '../form/FormModal.tsx';
import FormGroup from '../form/FormGroup.tsx';
import FormInputRow from '../form/FormInputRow.tsx';
import type { CreateKpiInput, KpiTarget } from '../../types/kpi';
import type { FieldConfig } from '../../types/FieldConfig';
import { useCollectionPoints } from '../../hooks/useCollectionPoint.ts';

const blank: CreateKpiInput = {
  title: '', targetValue: 0, unit: 'kg', startDate: '', endDate: '', category: '',
  metricKey: '', aggregation: 'sum', collectionPointId: null, disposalMethod: '',
};

export function KpiTargetForm({ target, targets, categories, columns, onClose, onSave, saving }: {
  target: KpiTarget | null;
  targets: KpiTarget[];
  categories: string[];
  columns: FieldConfig[];
  onClose: () => void;
  onSave: (data: CreateKpiInput) => Promise<boolean>;
  saving: boolean;
}) {
  const id = useId();
  const collectionPoints = useCollectionPoints();
  const [form, setForm] = useState<CreateKpiInput>(() => target ? {
    title: target.title, targetValue: target.targetValue, unit: target.unit,
    startDate: target.startDate, endDate: target.endDate, category: target.category,
    metricKey: target.metricKey, aggregation: target.aggregation,
    collectionPointId: target.collectionPointId, disposalMethod: target.disposalMethod,
  } : { ...blank });
  useEffect(() => {
    if (collectionPoints.isLoading) return;
    setForm(previous => previous.collectionPointId != null &&
      !collectionPoints.activePoints.some(point => point.id === String(previous.collectionPointId))
      ? { ...previous, collectionPointId: null } : previous);
  }, [collectionPoints.activePoints, collectionPoints.isLoading]);
  const [touched, setTouched] = useState(false);
  const [newCategory, setNewCategory] = useState(() => !target || !categories.includes(target.category.trim()));
  const duplicateTitle = !!form.title.trim() && targets.some(existing =>
    existing.id !== target?.id && existing.title.trim().toLocaleLowerCase() === form.title.trim().toLocaleLowerCase());
  const selectedMetricMissing = !!target && target.metricKey !== 'submissions' &&
    !columns.some(column => column.key === target.metricKey);
  const validMetric = form.metricKey === 'submissions' || columns.some(column => column.key === form.metricKey) ||
    (selectedMetricMissing && form.metricKey === target.metricKey);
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
    <FormModal
      title={target ? 'Edit KPI Target' : 'Create KPI Target'}
      busy={saving}
      onCancel={onClose}
      onSubmit={() => { setTouched(true); return invalid ? false : onSave(form); }}
      submitActionName={target ? 'Save KPI target' : 'Create KPI target'}
      submitLabel={saving ? 'Saving…' : target ? 'Save Changes' : 'Create Target'}
    >
              <FormGroup>
                <FormInput
                  id={`${id}-name`}
                  label="Title"
                  autoFocus
                  value={form.title}
                  onChange={event => set('title', event.target.value)}
                  aria-invalid={touched && (!form.title.trim() || duplicateTitle)}
                  aria-describedby={touched && (!form.title.trim() || duplicateTitle) ? `${id}-name-error` : undefined}
                  required
                  maxLength={120}
                />
                {touched && (!form.title.trim() || duplicateTitle) && <span id={`${id}-name-error`} className="kpi-error" role="alert">{duplicateTitle ? 'A KPI target with this title already exists. Choose a different title.' : 'Enter a title.'}</span>}
              </FormGroup>
              <FormGroup>
                <FormDropdown
                  id={`${id}-metric`}
                  label="Submission metric"
                  value={form.metricKey}
                  onChange={event => {
                    const metricKey = event.target.value;
                    setForm(previous => ({
                      ...previous,
                      metricKey,
                      aggregation: metricKey === 'submissions' ? 'count' : 'sum',
                      unit: metricKey === 'submissions' ? 'count' : (columns.find(column => column.key === metricKey)?.unit || 'kg'),
                    }));
                  }}
                  aria-invalid={touched && !validMetric}
                  options={[
                     { value: '', label: 'Select a metric' },
                     { value: 'submissions', label: 'Number of approved submissions' },
                     ...(selectedMetricMissing ? [{ value: target.metricKey, label: target.metricKey }] : []),
                     ...columns.map(column => ({ value: column.key, label: column.label })),
                  ]}
                />
                {touched && !validMetric && <span className="kpi-error">Select an available metric.</span>}
              </FormGroup>
              <FormDropdown
                id={`${id}-aggregation`}
                label="Aggregation rule"
                value={form.aggregation}
                onChange={event => set('aggregation', event.target.value as CreateKpiInput['aggregation'])}
                options={form.metricKey === 'submissions'
                  ? [{ value: 'count', label: 'Count submissions' }]
                  : [{ value: 'sum', label: 'Sum values' }, { value: 'average', label: 'Average value' }]}
              />
              <FormInputRow columns="2:1">
                <FormGroup>
                  <FormInput
                    id={`${id}-target`}
                    label="Target value"
                    type="number"
                    min="1"
                    step="1"
                    value={form.targetValue || ''}
                    onChange={event => set('targetValue', event.target.value === '' ? 0 : Number(event.target.value))}
                    required
                  />
                  {touched && (!Number.isSafeInteger(form.targetValue) || form.targetValue <= 0) && <span className="kpi-error">Enter a positive whole number.</span>}
                </FormGroup>
                <FormInput
                  id={`${id}-unit`}
                  label="Unit"
                  value={form.unit}
                  onChange={event => set('unit', event.target.value)}
                  readOnly={form.metricKey === 'submissions'}
                  maxLength={20}
                />
              </FormInputRow>
              <FormGroup>
                <FormDropdown
                  id={`${id}-category`}
                  label="Category / scope"
                  value={newCategory ? '' : form.category}
                  onChange={event => {
                    setNewCategory(event.target.value === '');
                    set('category', event.target.value);
                  }}
                  aria-invalid={touched && !form.category.trim()}
                  options={[
                    ...categories.map(category => ({ value: category, label: category })),
                    { value: '', label: 'Create new category…' },
                  ]}
                />
                {newCategory && <input id={`${id}-new-category`} className={`kpi-input kpi-new-category ${touched && !form.category.trim() ? 'kpi-invalid' : ''}`} value={form.category} onChange={event => set('category', event.target.value)} aria-label="New category name" required maxLength={80} placeholder="New category name" />}
                {touched && !form.category.trim() && <span className="kpi-error">Enter a category or scope.</span>}
              </FormGroup>
              <FormDropdown
                id={`${id}-area`}
                label="Collection point (optional)"
                value={form.collectionPointId == null ? '' : String(form.collectionPointId)}
                onChange={event => set('collectionPointId', event.target.value ? Number(event.target.value) : null)}
                options={[
                  { value: '', label: 'All collection points' },
                   ...collectionPoints.activePoints.map(point => ({ value: point.id, label: point.label })),
                ]}
              />
              <FormDropdown
                id={`${id}-method`}
                label="Disposal method (optional)"
                value={form.disposalMethod}
                onChange={event => set('disposalMethod', event.target.value)}
                options={[
                  { value: '', label: 'All methods' },
                  { value: 'Composting', label: 'Composting' },
                  { value: 'Anaerobic Digestion', label: 'Anaerobic Digestion' },
                  { value: 'Recycling', label: 'Recycling' },
                  { value: 'Landfill', label: 'Landfill' },
                ]}
              />
              <FormInputRow>
                <FormGroup>
                  <FormInput
                    id={`${id}-start`}
                    label="Start date"
                    type="date"
                    value={form.startDate}
                    onChange={event => set('startDate', event.target.value)}
                    required
                  />
                  {touched && !form.startDate && <span className="kpi-error">Select a start date.</span>}
                </FormGroup>
                <FormGroup>
                  <FormInput
                    id={`${id}-end`}
                    label="End date"
                    type="date"
                    min={form.startDate}
                    value={form.endDate}
                    onChange={event => set('endDate', event.target.value)}
                    required
                  />
                  {touched && (!form.endDate || form.endDate < form.startDate) && <span className="kpi-error">End date must be on or after start date.</span>}
                </FormGroup>
              </FormInputRow>
    </FormModal>
  );
}

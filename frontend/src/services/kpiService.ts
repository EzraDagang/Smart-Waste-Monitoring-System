import type { CreateKpiInput, KpiTarget, UpdateKpiInput } from '../types/kpi';

const delay = () => new Promise<void>(resolve => setTimeout(resolve, 350));

// All KPI progress is mock-only. When backend aggregation is available,
// replace getKpiTargets with one KPI-specific fetch instead of reading submissions.
let targets: KpiTarget[] = [
  {
    id: 'composting', title: 'Organic Waste Composting', targetValue: 12000,
    currentValue: 7800, unit: 'kg', startDate: '2026-01-01', endDate: '2026-12-31',
    category: 'Organic Waste', metricKey: 'waste_composted', aggregation: 'sum', collectionArea: '', disposalMethod: '',
    status: 'On Track', historyData: [
      { date: '2026-01-01', value: 700, target: 1000 },
      { date: '2026-03-01', value: 2300, target: 3000 },
      { date: '2026-05-01', value: 3900, target: 5000 },
      { date: '2026-07-01', value: 5600, target: 7000 },
      { date: '2026-09-01', value: 7800, target: 9000 },
    ],
  },
  {
    id: 'recyclables', title: 'Recyclables Collection', targetValue: 9000,
    currentValue: 4100, unit: 'kg', startDate: '2026-01-01', endDate: '2026-12-31',
    category: 'Recycling', metricKey: 'waste_separated_collected', aggregation: 'sum', collectionArea: '', disposalMethod: '',
    status: 'Behind', historyData: [
      { date: '2026-01-01', value: 450, target: 750 },
      { date: '2026-03-01', value: 1200, target: 2250 },
      { date: '2026-05-01', value: 2300, target: 3750 },
      { date: '2026-07-01', value: 3100, target: 5250 },
      { date: '2026-09-01', value: 4100, target: 6750 },
    ],
  },
  {
    id: 'submissions', title: 'Approved Waste Submissions', targetValue: 2000,
    currentValue: 2150, unit: 'count', startDate: '2026-01-01', endDate: '2026-12-31',
    category: 'Engagement', metricKey: 'submissions', aggregation: 'count', collectionArea: '', disposalMethod: '',
    status: 'Achieved', historyData: [
      { date: '2026-01-01', value: 250, target: 170 },
      { date: '2026-03-01', value: 680, target: 500 },
      { date: '2026-05-01', value: 1050, target: 830 },
      { date: '2026-07-01', value: 1600, target: 1170 },
      { date: '2026-09-01', value: 2150, target: 1500 },
    ],
  },
];

function validate(data: CreateKpiInput) {
  if (!data.title.trim() || !data.category.trim() || !data.unit.trim() || !data.metricKey ||
      !['sum', 'average', 'count'].includes(data.aggregation) ||
      (data.metricKey === 'submissions' ? data.aggregation !== 'count' : data.aggregation === 'count') ||
      !Number.isFinite(data.targetValue) || data.targetValue <= 0 ||
      !data.startDate || !data.endDate || data.endDate < data.startDate) {
    throw new Error('Enter a metric, aggregation, title, category, positive target, and valid date range.');
  }
}

function statusFor(target: KpiTarget): KpiTarget['status'] {
  if (target.currentValue >= target.targetValue) return 'Achieved';
  const start = new Date(`${target.startDate}T00:00:00`).getTime();
  const end = new Date(`${target.endDate}T00:00:00`).getTime();
  const elapsed = Math.max(0, Math.min(1, (Date.now() - start) / Math.max(1, end - start)));
  return target.currentValue / target.targetValue >= elapsed ? 'On Track' : 'Behind';
}

export const kpiService = {
  async getKpiTargets(): Promise<KpiTarget[]> {
    await delay();
    return structuredClone(targets);
  },
  async createKpiTarget(data: CreateKpiInput): Promise<KpiTarget> {
    await delay();
    validate(data);
    const target: KpiTarget = {
      ...data, title: data.title.trim(), category: data.category.trim(),
      id: crypto.randomUUID(), currentValue: 0, status: 'On Track', historyData: [],
    };
    target.status = statusFor(target);
    targets = [...targets, target];
    return structuredClone(target);
  },
  async updateKpiTarget(id: string, data: UpdateKpiInput): Promise<KpiTarget> {
    await delay();
    const previous = targets.find(target => target.id === id);
    if (!previous) throw new Error('KPI target not found.');
    const updated: KpiTarget = { ...previous, ...data };
    validate(updated);
    updated.title = updated.title.trim();
    updated.category = updated.category.trim();
    // A changed source/scope has no matching mock observations to reuse.
    if (updated.metricKey !== previous.metricKey || updated.aggregation !== previous.aggregation ||
        updated.collectionArea !== previous.collectionArea || updated.disposalMethod !== previous.disposalMethod ||
        updated.startDate !== previous.startDate || updated.endDate !== previous.endDate) {
      updated.currentValue = 0;
      updated.historyData = [];
    } else {
      updated.historyData = previous.historyData.map(point => ({
        ...point, target: point.target * updated.targetValue / previous.targetValue,
      }));
    }
    updated.status = statusFor(updated);
    targets = targets.map(target => target.id === id ? updated : target);
    return structuredClone(updated);
  },
  async deleteKpiTarget(id: string): Promise<void> {
    await delay();
    if (!targets.some(target => target.id === id)) throw new Error('KPI target not found.');
    targets = targets.filter(target => target.id !== id);
  },
};

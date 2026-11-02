export interface KpiHistoryPoint {
  date: string;
  value: number;
  target: number;
}

export interface KpiTarget {
  id: string;
  title: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  startDate: string;
  endDate: string;
  category: string;
  metricKey: string;
  aggregation: 'sum' | 'average' | 'count';
  collectionArea: string;
  disposalMethod: string;
  status: 'On Track' | 'Behind' | 'Achieved';
  historyData: KpiHistoryPoint[];
}

export type CreateKpiInput = Pick<KpiTarget, 'title' | 'targetValue' | 'unit' | 'startDate' | 'endDate' | 'category' | 'metricKey' | 'aggregation' | 'collectionArea' | 'disposalMethod'>;
export type UpdateKpiInput = Partial<CreateKpiInput>;

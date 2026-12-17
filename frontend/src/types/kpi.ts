export interface KpiHistoryPoint {
  date: string;
  /** Omitted on dates with no approved submissions. */
  value?: number;
  target: number;
}

export interface KpiTarget {
  /** Unique identifier for this KPI configuration. */
  id: string;
  /** Human-readable name shown on cards, charts, and reports. */
  title: string;
  /** Goal to reach within the configured date range, expressed in `unit`. */
  targetValue: number;
  /** Observed progress in `unit`; calculated from approved submissions by the backend. */
  currentValue: number;
  /** Display unit for the goal and observed value, such as kg or count. */
  unit: string;
  /** First day included in the KPI period (YYYY-MM-DD). */
  startDate: string;
  /** Last day included in the KPI period (YYYY-MM-DD). */
  endDate: string;
  /** Admin-defined grouping or scope label, such as Recycling. */
  category: string;
  /** Waste submission column key to measure, or `submissions` for record count. */
  metricKey: string;
  /** Rule for combining matching submission values: total, mean, or record count. */
  aggregation: 'sum' | 'average' | 'count';
  /** Optional collection-point filter; null means all points. */
  collectionPointId: number | null;
  /** Optional disposal-method filter; empty string means all methods. */
  disposalMethod: string;
  /** Progress classification relative to the goal and elapsed period. */
  status: 'On Track' | 'Behind' | 'Achieved';
  archived: boolean;
  /** Time-series observations and planned values used by the progress chart. */
  historyData: KpiHistoryPoint[];
}

export type CreateKpiInput = Pick<KpiTarget, 'title' | 'targetValue' | 'unit' | 'startDate' | 'endDate' | 'category' | 'metricKey' | 'aggregation' | 'collectionPointId' | 'disposalMethod'>;
export type UpdateKpiInput = Partial<CreateKpiInput>;

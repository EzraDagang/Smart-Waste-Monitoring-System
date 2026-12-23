import type { kpiAggregationEnum, mainDisposalMethodEnum } from '../db/schema.js';

export type KpiAggregation = (typeof kpiAggregationEnum.enumValues)[number];
export type KpiDisposalMethod = (typeof mainDisposalMethodEnum.enumValues)[number];

export type KpiInput = {
    title: string;
    targetValue: number;
    unit: string;
    startDate: string;
    endDate: string;
    category: string;
    metricKey: string;
    aggregation: KpiAggregation;
    collectionPointId: number | null;
    disposalMethod: KpiDisposalMethod | '';
};

export type UpdateKpiInput = Partial<KpiInput>;

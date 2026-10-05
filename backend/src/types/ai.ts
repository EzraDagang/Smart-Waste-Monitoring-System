export interface AnomalyDetail {
    column: string;
    reason: string;
}

export interface AnalyzationResult {
    id: number;
    is_anomaly: boolean;
    anomalies: AnomalyDetail[];
}
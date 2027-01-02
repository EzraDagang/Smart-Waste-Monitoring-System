export interface AnomalyDetail {
    /** Null when the overall combination is unusual, not one column. */
    column: string | null;
    reason: string;
}

export interface AnalyzationResult {
    id: number;
    is_anomaly: boolean;
    anomalies: AnomalyDetail[];
}
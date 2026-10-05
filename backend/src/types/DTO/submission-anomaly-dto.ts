export type SubmissionAnomalyStatus = 'ACTIVE' | 'INACTIVE';

export interface SubmissionAnomaly {
    id: number;
    created_at: string;
    column_name: string;
    status: SubmissionAnomalyStatus;
    submission_id: string;
    reason: string;
}

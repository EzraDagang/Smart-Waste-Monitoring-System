export interface SubmissionAnomaly {
    id: number;
    created_at: string;
    column_name: string;
    status: 'ACTIVE' | 'INACTIVE';
    submission_id: string;
    reason: string;
}

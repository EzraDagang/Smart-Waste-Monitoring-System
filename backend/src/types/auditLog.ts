export type AuditLogActionType = 'INSERT' | 'UPDATE' | 'DELETE' | 'ADD COLUMN' | 'DROP COLUMN' | 'RESTORE';

export type AuditLogStatus = 'INFO LOG' | 'RESTORED' | 'EXPIRED' | 'PENDING RESTORE';

export interface AuditLog {
    id: string;
    created_at: string;
    performed_by: string;
    action_type: AuditLogActionType;
    record_id: string | null;
    old_data: Record<string, unknown> | null;
    new_data: Record<string, unknown> | null;
    status: AuditLogStatus;
}

export interface AuditLogInsert {
    id?: string;
    performed_by: string;
    action_type: AuditLogActionType;
    record_id?: string | string[];
    old_data?: Record<string, unknown> | null;
    new_data?: Record<string, unknown> | null;
    status?: AuditLogStatus;
}

export interface AuditLogFilter {
    field: string;
    operator: string;
    value: unknown;
}

export interface AuditLogListResponse {
    data: AuditLog[];
    total: number;
}

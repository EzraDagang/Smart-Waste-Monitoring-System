export interface DataChangeRecord {
    [key: string]: number | string;
}

export type AuditLogStatus = "INFO LOG" | "RESTORED" | "EXPIRED" | "PENDING RESTORE"
export type AuditLogActionType = 'INSERT' | 'UPDATE' | 'DELETE' | 'ADD COLUMN' | 'DROP COLUMN' | 'RESTORE'

export interface AuditLogApiResponse{
    action_type: AuditLogActionType;
    created_at: string; // ISO 8601 Timestamp
    id: string; // UUID
    new_data?: DataChangeRecord;
    old_data?: DataChangeRecord;
    performed_by?: string;
    record_id?: string; // UUID
    status?: AuditLogStatus;
}

export interface AuditLog{
    actionType: AuditLogActionType;
    createdAt: string; // ISO 8601 Timestamp
    id: string; // UUID
    newData?: DataChangeRecord;
    oldData?: DataChangeRecord;
    performedBy?: string;
    recordId?: string; // UUID
    status?: AuditLogStatus;
}

export const auditLogAPIResponseToAuditLog = (item: AuditLogApiResponse): AuditLog => ({
    actionType: item.action_type,
    createdAt: item.created_at,
    id: item.id,
    newData: item.new_data,
    oldData: item.old_data,
    performedBy: item.performed_by,
    recordId: item.record_id,
    status: item.status,
});

export const auditLogAPIResponseListToAuditLogList = (
    responseList: AuditLogApiResponse[]
): AuditLog[] => {
    if (!Array.isArray(responseList)) return [];
    return responseList.map(auditLogAPIResponseToAuditLog);
};

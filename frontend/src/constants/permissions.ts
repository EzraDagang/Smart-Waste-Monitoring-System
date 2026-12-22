export const PERMISSIONS = {
    DASHBOARD: 'Dashboard',
    DATA_SUBMISSION: 'Data Submission',
    SUBMISSION_REVIEW: 'Submission Review',
    DATA_MANAGEMENT: 'Data Management',
    AUDIT_LOGS: 'Audit Logs',
    PUBLIC_TRANSPARENCY: 'Public Transparency',
    ACCOUNTS_AND_ROLES: 'Accounts & Roles',
    KPI_MONITORING: 'KPI Monitoring',
    REPORTS: 'Reports',
    COLLECTION: 'Collection',
    COLLECTION_POINT_MANAGEMENT: 'Collection Point Management',
    COLLECTION_POINT_PICKUP: 'Collection Point Pickup',
    UPDATE_COLLECTION_POINT: 'Update Collection Point',
} as const;

export const AVAILABLE_PERMISSIONS = Object.values(PERMISSIONS);

// The assistant is part of dashboard analytics. The API also requires a staff role.
export const isAssistantStaff = (role: string | null) => role === 'admin' || role === 'super_admin';

export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
    super_admin: [
        PERMISSIONS.DASHBOARD,
        PERMISSIONS.DATA_SUBMISSION,
        PERMISSIONS.SUBMISSION_REVIEW,
        PERMISSIONS.DATA_MANAGEMENT,
        PERMISSIONS.AUDIT_LOGS,
        PERMISSIONS.PUBLIC_TRANSPARENCY,
        PERMISSIONS.ACCOUNTS_AND_ROLES,
        PERMISSIONS.REPORTS,
    ],
    admin: [
        PERMISSIONS.DASHBOARD,
        PERMISSIONS.SUBMISSION_REVIEW,
        PERMISSIONS.DATA_MANAGEMENT,
        PERMISSIONS.AUDIT_LOGS,
        PERMISSIONS.PUBLIC_TRANSPARENCY,
        PERMISSIONS.REPORTS,
    ],
    ptj: [PERMISSIONS.DATA_SUBMISSION],
};

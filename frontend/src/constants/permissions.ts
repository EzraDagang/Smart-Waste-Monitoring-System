export const PERMISSIONS = {
    DASHBOARD: 'Dashboard',
    AI_ASSISTANT: 'AI Assistant',
    DATA_SUBMISSION: 'Data Submission',
    SUBMISSION_REVIEW: 'Submission Review',
    DATA_MANAGEMENT: 'Data Management',
    AUDIT_LOGS: 'Audit Logs',
    PUBLIC_TRANSPARENCY: 'Public Transparency',
    ACCOUNTS_AND_ROLES: 'Accounts & Roles',
    KPI_MONITORING: 'KPI Monitoring',
    REPORTS: 'Reports',
    COLLECTION_POINT_MANAGEMENT: 'Collection Point Management',
    COLLECTION_POINT_PICKUP: 'Collection Point Pickup',
    UPDATE_COLLECTION_POINT: 'Update Collection Point',
} as const;

// The assistant API requires a staff role in addition to its page permission.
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
    truck_driver: [PERMISSIONS.COLLECTION_POINT_PICKUP],
};

export const ROLES = [
    { name: 'Super Admin', value: 'super_admin' },
    { name: 'Admin', value: 'admin' },
    { name: 'PTJ', value: 'ptj' },
    { name: 'Truck Driver', value: 'truck_driver' },
];

import {
    faChartLine, faClipboardCheck, faDatabase, faFileLines, faFileWord, faGauge,
    faGlobe, faList, faRecycle, faTruck,
    faUsers, faWrench, faCommentDots,
} from '@fortawesome/free-solid-svg-icons';
import { isAssistantStaff, PERMISSIONS } from './permissions';

export function getRolePages(role: string | null) {
    return [
        { name: 'Dashboard', shortName: 'Home', path: '/', permission: PERMISSIONS.DASHBOARD, icon: faGauge },
        ...(isAssistantStaff(role) ? [
            { name: 'AI Assistant', shortName: 'Assistant', path: '/assistant', permission: PERMISSIONS.AI_ASSISTANT, icon: faCommentDots },
        ] : []),
        { name: 'Data Submission', shortName: 'Submit', path: '/submit', permission: PERMISSIONS.DATA_SUBMISSION, icon: faFileLines },
        { name: 'Submission Review', shortName: 'Review', path: '/approve', permission: PERMISSIONS.SUBMISSION_REVIEW, icon: faClipboardCheck },
        { name: 'Data Management', shortName: 'Data', path: '/data', permission: PERMISSIONS.DATA_MANAGEMENT, icon: faDatabase },
        { name: 'KPI Monitoring', shortName: 'KPI', path: '/kpi', permission: PERMISSIONS.KPI_MONITORING, icon: faChartLine },
        { name: 'Reports', shortName: 'Reports', path: '/reports', permission: PERMISSIONS.REPORTS, icon: faFileWord },
        { name: 'Collection Points', shortName: 'Points', path: '/collection', permission: PERMISSIONS.COLLECTION_POINT_MANAGEMENT, icon: faRecycle },
        { name: 'Collection Point Pickup', shortName: 'Pickup', path: '/collection/pickup', permission: PERMISSIONS.COLLECTION_POINT_PICKUP, icon: faTruck },
        { name: 'Update Collection Point', shortName: 'Update', path: '/collection/update', permission: PERMISSIONS.UPDATE_COLLECTION_POINT, icon: faWrench },
        { name: 'Public Transparency', shortName: 'Public', path: '/transparency', permission: PERMISSIONS.PUBLIC_TRANSPARENCY, icon: faGlobe },
        { name: 'Account Settings', shortName: 'Accounts', path: '/settings', permission: PERMISSIONS.ACCOUNTS_AND_ROLES, icon: faUsers },
        { name: 'Audit Logs', shortName: 'Audit', path: '/audit-logs', permission: PERMISSIONS.AUDIT_LOGS, icon: faList },
    ];
}

export function getNavigationItems(role: string | null, permissions: string[]) {
    return getRolePages(role).filter(item => permissions.includes(item.permission));
}

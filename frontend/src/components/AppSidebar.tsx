import { useState } from 'react';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faBars, faChartLine, faClipboardCheck, faDatabase, faFileLines, faFileWord, faGauge,
    faGlobe, faList, faRecycle, faRightFromBracket, faTruck, faUser,
    faUsers, faWrench,
} from '@fortawesome/free-solid-svg-icons';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../context/AuthContext';
import {PERMISSIONS} from "../constants/permissions.ts";
import { useIsMobile } from '../hooks/useIsMobile';
import MobileNav from './MobileNav';

const SIDEBAR_STORAGE_KEY = 'sidebar.collapsed';

export const Sidebar = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, permissions } = useAuth();
    const isMobile = useIsMobile();
    const [collapsed, setCollapsed] = useState(() => {
        try {
            return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    });

    const toggleCollapsed = () => {
        setCollapsed(previous => {
            const next = !previous;
            try {
                window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
            } catch {
                // The sidebar remains usable if storage is unavailable.
            }
            return next;
        });
    };

    const navItems = [
        { name: 'Dashboard', shortName: 'Home', path: '/', permission: PERMISSIONS.DASHBOARD, icon: faGauge },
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

    const filteredNavItems = navItems.filter(item => permissions.includes(item.permission));

    const handleLogout = async () => {
        const { error } = await supabase.auth.signOut();
        if (error) {
            console.error('Error logging out:', error.message);
        } else {
            navigate('/login');
        }
    };

    const userName = user?.user_metadata?.full_name || user?.email || 'User';

    if (isMobile) {
        return <MobileNav items={filteredNavItems} userName={userName} onLogout={handleLogout} />;
    }

    return (
        <aside className={`sidebar${collapsed ? ' sidebar--collapsed' : ''}`}>
            <div className="sidebar-header">
                <span aria-hidden="true">♻️</span>
                {!collapsed && <span>UMZWC</span>}
                <button type="button" className="sidebar-toggle" onClick={toggleCollapsed}
                    aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed}
                    title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
                    <FontAwesomeIcon icon={faBars} aria-hidden="true" />
                </button>
            </div>

            <nav className="sidebar-nav" aria-label="Main navigation">
                {filteredNavItems.map((item) => {
                    const isActive = location.pathname === item.path;
                    return (
                        <Link
                            key={item.path}
                            to={item.path}
                            className={`nav-button ${isActive ? 'active' : ''}`}
                            aria-label={collapsed ? item.name : undefined}
                            aria-current={isActive ? 'page' : undefined}
                            title={collapsed ? item.name : undefined}
                        >
                            <FontAwesomeIcon icon={item.icon} aria-hidden="true" />
                            {!collapsed && <span>{item.name}</span>}
                        </Link>
                    );
                })}
            </nav>

            <div className="sidebar-footer">
                <div className="sidebar-user" title={collapsed ? userName : undefined} aria-label={collapsed ? userName : undefined}>
                    <FontAwesomeIcon icon={faUser} aria-hidden="true" />
                    {!collapsed && <span className="sidebar-user-name">{userName}</span>}
                </div>
                <button
                    type="button"
                    onClick={handleLogout}
                    className="nav-button"
                    style={{ color: '#dc2626' }}
                    aria-label={collapsed ? 'Logout' : undefined}
                    title={collapsed ? 'Logout' : undefined}
                >
                    <FontAwesomeIcon icon={faRightFromBracket} aria-hidden="true" />
                    {!collapsed && <span>Logout</span>}
                </button>
            </div>
        </aside>
    );
};

import {Link, useLocation, useNavigate} from 'react-router-dom';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../context/AuthContext';
import {PERMISSIONS} from "../constants/permissions.ts";

export const Sidebar = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, permissions } = useAuth();

    const navItems = [
        { name: 'Dashboard', path: '/', permission: PERMISSIONS.DASHBOARD },
        { name: 'Data Submission', path: '/submit', permission: PERMISSIONS.DATA_SUBMISSION },
        { name: 'Submission Review', path: '/approve', permission: PERMISSIONS.SUBMISSION_REVIEW },
        { name: 'Data Management', path: '/data', permission: PERMISSIONS.DATA_MANAGEMENT },
        { name: 'KPI Monitoring', path: '/kpi', permission: PERMISSIONS.KPI_MONITORING },
        { name: 'Collection Points', path: '/collection', permission: PERMISSIONS.COLLECTION_POINT_MANAGEMENT },
        { name: 'Collection Point Pickup', path: '/collection/pickup', permission: PERMISSIONS.COLLECTION_POINT_PICKUP },
        { name: 'Update Collection Point', path: '/collection/update', permission: PERMISSIONS.UPDATE_COLLECTION_POINT},
        { name: 'Public Transparency', path: '/transparency', permission: PERMISSIONS.PUBLIC_TRANSPARENCY },
        { name: 'Account Settings', path: '/settings', permission: PERMISSIONS.ACCOUNTS_AND_ROLES },
        { name: 'Audit Logs', path: '/audit-logs', permission: PERMISSIONS.AUDIT_LOGS },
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

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <span>♻️</span> UMZWC
            </div>

            <nav className="sidebar-nav" style={{ flex: 1 }}>
                {filteredNavItems.map((item) => {
                    const isActive = location.pathname === item.path;
                    return (
                        <Link
                            key={item.path}
                            to={item.path}
                            className={`nav-button ${isActive ? 'active' : ''}`}
                        >
                            {item.name}
                        </Link>
                    );
                })}
            </nav>

            <div style={{ padding: '10px', borderTop: '1px solid var(--border)' }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '0.75rem 1rem',
                    fontSize: '0.875rem',
                    color: 'var(--foreground)',
                    marginBottom: '0.5rem'
                }}>
                    <span>👤</span>
                    <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {userName}
                    </span>
                </div>
                <button
                    onClick={handleLogout}
                    className="nav-button"
                    style={{ color: '#dc2626', width: '100%', justifyContent: 'flex-start' }}
                >
                    Logout
                </button>
            </div>
        </aside>
    );
};

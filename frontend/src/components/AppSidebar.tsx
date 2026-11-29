import {Link, useLocation, useNavigate} from 'react-router-dom';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../context/AuthContext';

export const Sidebar = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, role, permissions } = useAuth();

    const navItems = [
        { name: 'Dashboard', path: '/', permission: 'Dashboard' },
        { name: 'Data Submission', path: '/submit', permission: 'Data Submission' },
        { name: 'Submission Review', path: '/approve', permission: 'Submission Review' },
        { name: 'Data Management', path: '/data', permission: 'Data Management' },
        { name: 'KPI Monitoring', path: '/kpi', permission: 'Dashboard' },
        { name: 'Collection Points', path: '/collection', permission: 'Collection' },
        { name: 'Collection Point Pickup', path: '/collection/pickup', permission: 'Collection' },
        { name: 'Update Collection Point', path: '/collection/update', permission: 'Collection' },
        { name: 'Public Transparency', path: '/transparency', permission: 'Public Transparency' },
        { name: 'Account Settings', path: '/settings', permission: 'Accounts & Roles' },
        { name: 'Audit Logs', path: '/audit-logs', permission: 'Audit Logs' },
    ];

    const filteredNavItems = navItems.filter(item => {
        if (item.path === '/collection') return role === 'super_admin';
        if (item.path === '/collection/pickup') return role === 'super_admin' || role === 'truck_driver';
        if (item.path === '/collection/update') return role === 'ptj' || role === 'admin' || role === 'super_admin';
        return permissions.includes(item.permission) &&
            (item.path !== '/kpi' || role === 'admin' || role === 'super_admin');
    });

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

import {Link, useLocation, useNavigate} from 'react-router-dom';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../context/AuthContext';

export const Sidebar = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, role } = useAuth();

    const navItems = [
        { name: 'Dashboard', path: '/', roles: ['admin', 'super_admin'] },
        { name: 'Data Submission', path: '/submit', roles: ['ptj', 'admin', 'super_admin'] },
        { name: 'Submission Review', path: '/approve', roles: ['admin', 'super_admin'] },
        { name: 'Data Management', path: '/data', roles: ['admin', 'super_admin'] },
        { name: 'Public Transparency', path: '/transparency', roles: ['admin', 'super_admin'] },
        { name: 'Account Settings', path: '/settings', roles: ['super_admin'] },
        { name: 'Audit Logs', path: '/audit-logs', roles: ['admin', 'super_admin'] },
    ];

    const filteredNavItems = navItems.filter(item => role && item.roles.includes(role));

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
                    🚪 Logout
                </button>
            </div>
        </aside>
    );
};
import {Link, useLocation, useNavigate} from 'react-router-dom';
import { supabase } from '../config/supabaseClient';

export const Sidebar = () => {
    const location = useLocation();
    const navigate = useNavigate();

    const navItems = [
        { name: 'Data Submission', path: '/submit' },
        { name: 'Submission Review', path: '/approve' },
        { name: 'Data Management', path: '/data' },
        { name: 'Audit Logs', path: '/audit-logs' },
        { name: 'Account Settings', path: '/settings' },
    ];

    const handleLogout = async () => {
        const { error } = await supabase.auth.signOut();
        if (error) {
            console.error('Error logging out:', error.message);
        } else {
            navigate('/login');
        }
    };

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <span>♻️</span> UMZWC
            </div>

            <nav className="sidebar-nav" style={{ flex: 1 }}>
                {navItems.map((item) => {
                    const isActive = location.pathname === item.path || (location.pathname === '/' && item.path === '/submit');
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
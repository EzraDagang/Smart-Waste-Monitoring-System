import { useState, useSyncExternalStore } from 'react';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBars, faRightFromBracket, faUser } from '@fortawesome/free-solid-svg-icons';
import { supabase } from '../config/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { getNavigationItems } from '../constants/navigation';
import { useIsMobile } from '../hooks/useIsMobile';
import MobileNav from './MobileNav';

const SIDEBAR_STORAGE_KEY = 'sidebar.collapsed';
const narrowScreen = globalThis.matchMedia?.('(max-width: 640px)');
function observeWidth(update: () => void) {
    narrowScreen?.addEventListener('change', update);
    return () => narrowScreen?.removeEventListener('change', update);
}

export const Sidebar = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    const { user, role, permissions } = useAuth();
    const narrow = useSyncExternalStore(observeWidth, () => narrowScreen?.matches ?? false);
    const compactChat = narrow && location.pathname === '/assistant';
    const [expanded, setExpanded] = useState(false);
    const [preference, setCollapsed] = useState(() => {
        try {
            return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    });

    const collapsed = compactChat ? !expanded : preference;
    const toggleCollapsed = () => {
        if (compactChat) return setExpanded(!expanded);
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

    const filteredNavItems = getNavigationItems(role, permissions);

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
        <aside className={`sidebar${collapsed ? ' sidebar--collapsed' : ''}${compactChat && expanded ? ' wa-nav-open' : ''}`}>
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

import {Link, useLocation} from 'react-router-dom';

export const Sidebar = () => {
    const location = useLocation();

    const navItems = [
        {name: 'Submit Data', path: '/submit'},
        {name: 'Review Data', path: '/approve'},
        { name: 'Data Submission', path: '/submit' },
        { name: 'Submission Review', path: '/approve' },
        { name: 'Data Management', path: '/data' },
    ];

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <span>♻️</span> UMZWC
            </div>

            <nav className="sidebar-nav">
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
        </aside>
    );
};
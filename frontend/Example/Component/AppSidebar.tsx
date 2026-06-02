import { Link, useLocation } from 'react-router-dom';

export const Sidebar = () => {
    const location = useLocation();
    
    const navItems = [
        { name: 'Submit Data', path: '/submit' },
        { name: 'Review Data', path: '/approve' },
    ];

    return (
        <aside style={{ width: '260px', padding: '20px', borderRight: '1px solid #e5e7eb', height: '100vh' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '40px', fontWeight: 'bold', color: '#065f46' }}>
                <span>♻️</span> EcoWaste Manager
            </div>

            <nav style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {navItems.map((item) => {
                    const isActive = location.pathname === item.path || (location.pathname === '/' && item.path === '/submit');
                    return (
                        <Link
                            key={item.path}
                            to={item.path}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                padding: '12px 16px',
                                borderRadius: '12px',
                                textDecoration: 'none',
                                fontSize: '16px',
                                backgroundColor: isActive ? '#c6f6d5' : 'transparent',
                                color: isActive ? '#065f46' : '#374151',
                                fontWeight: isActive ? '600' : '500',
                            }}
                        >
                            {item.name}
                        </Link>
                    );
                })}
            </nav>
        </aside>
    );
};
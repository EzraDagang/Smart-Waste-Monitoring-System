import React from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Sidebar } from '../components/AppSidebar';
import { Header } from '../components/Header';

interface MainLayoutProps {
    headerTitle: string;
}

export const MainLayout: React.FC<MainLayoutProps> = ({ headerTitle }) => {
    const { user, isLoading } = useAuth();

    if (isLoading) {
        return <div className="flex h-screen items-center justify-center">Loading Data...</div>;
    }

    return (
        <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
            {/* Sidebar only renders if a user is logged in */}
            {user && <Sidebar />}

            <main style={{ 
                flex: 1, 
                display: 'flex', 
                flexDirection: 'column', 
                minWidth: 0, 
                height: '100vh' 
            }}>
                {headerTitle && <div className="layout-heading" style={{ padding: '40px 40px 0 40px' }}>
                    <Header title={headerTitle} />
                </div>}
                <div className="layout-page" style={{ flex: 1, padding: '0 40px 40px 40px', overflowY: 'auto' }}>
                    <Outlet />
                </div>
            </main>
        </div>
    );
};
